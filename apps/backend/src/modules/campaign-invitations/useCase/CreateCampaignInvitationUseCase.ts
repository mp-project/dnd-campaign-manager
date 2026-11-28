import { ConflictError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { CreateCampaignInvitationDto } from "#src/modules/campaign-invitations/domain/dto/CreateCampaignInvitationDto";
import {
  type CampaignInvitationResponseDto,
  toCampaignInvitationResponse,
} from "#src/modules/campaign-invitations/domain/dto/ResponseCampaignInvitationDto";
import { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Creates a pending invitation and emails a one-time token link in the reader's language; the token
 * itself is never returned. If the email cannot be delivered, the invitation is revoked again. An
 * account invited by user tag that switched invitation mails off gets only the letter.
 */
export class CreateCampaignInvitationUseCase {
  constructor(private readonly invitationsService: CampaignInvitationsService) {}

  async execute(
    context: RequestContext,
    campaignId: string,
    input: CreateCampaignInvitationDto,
  ): Promise<CampaignInvitationResponseDto> {
    const { actorId, actorEmail, campaignName } =
      await this.invitationsService.assertOwnerOrSysAdmin(context, campaignId);
    const target = await this.invitationsService.resolveTarget(input);
    this.invitationsService.assertNotSelf(target, { actorId, actorEmail });
    const mail = await this.invitationsService.planInvitationMail(target, actorId);

    if (mail.send) {
      this.invitationsService.assertEmailAvailable();
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + input.expiresInDays * DAY_MS);

    if (target.userId) {
      await this.invitationsService.assertNotMember(campaignId, target.userId);
    }

    const { token, tokenHash } = this.invitationsService.createToken();
    const { repository } = this.invitationsService;
    let invitation;

    try {
      invitation = await this.invitationsService.transactionManager.inTransaction(async (tx) => {
        await repository.updateExpired(tx, now, campaignId);

        const existing = await repository.findPendingByCampaignTarget(
          tx,
          campaignId,
          target.userId ? { targetUserId: target.userId } : { email: target.email },
        );

        if (existing) {
          throw new ConflictError("A pending invitation already exists for this target");
        }

        return repository.create(tx, {
          campaignId,
          email: target.email,
          // Only an invitation by user tag names the account; one by email address belongs to
          // whoever has that address (no account is looked up for it).
          targetUserId: target.userId,
          role: input.role,
          tokenHash,
          expiresAt,
          actorId,
        });
      });
    } catch (error) {
      if (this.invitationsService.isUniqueViolation(error)) {
        throw new ConflictError("A pending invitation already exists for this target");
      }

      throw error;
    }

    this.invitationsService.recordChange({
      action: "campaignInvitations.create",
      invitationId: invitation.id,
      campaignId,
      actorId,
      values: {
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        // By tag the account, by email only that it was one (the address stays out of the log).
        targetUserId: invitation.targetUserId,
        byEmail: invitation.targetUserId === null,
      },
    });

    try {
      // An account that wants no invitation mails gets only the letter (by user tag only).
      if (mail.send) {
        await this.invitationsService.sendInvitationEmail({
          to: target.email,
          campaignName,
          inviterName: mail.inviterName,
          role: input.role,
          expiresAt,
          token,
          audience: mail.audience,
        });
      }
    } catch (error) {
      // An invitation nobody received must not stay pending; the mail error is the answer.
      await this.invitationsService.transactionManager.inTransaction((tx) =>
        repository.updateStatus(tx, {
          status: "REVOKED",
          campaignId,
          invitationId: invitation.id,
          actorId,
          now: new Date(),
        }),
      );
      this.invitationsService.recordChange({
        action: "campaignInvitations.revoke",
        invitationId: invitation.id,
        campaignId,
        actorId,
        values: { status: "REVOKED" },
      });

      throw error;
    }

    // Only after the mail went out: an invitation taken back for a failed mail gets no letter.
    await this.invitationsService.announceCreated(invitation, actorId);

    return toCampaignInvitationResponse(invitation, target.userTag);
  }
}

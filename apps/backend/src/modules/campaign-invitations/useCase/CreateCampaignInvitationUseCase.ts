import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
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
    const { actorId, actorEmail, campaignName, kind } =
      await this.invitationsService.assertOwnerOrSysAdmin(context, campaignId);

    if (kind === "WORKBENCH" || kind === "OFFICIAL") {
      throw new ConflictError("An official workbench has no members", { reason: "workbench" });
    }

    if (kind === "LIBRARY") {
      throw new ConflictError("A library has no members", { reason: "library" });
    }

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

        if (input.characterId) {
          await this.invitationsService.assertCharacterInvitable(tx, campaignId, input.characterId);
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
          characterId: input.characterId ?? null,
        });
      });
    } catch (error) {
      if (this.invitationsService.isUniqueViolation(error)) {
        throw new ConflictError("A pending invitation already exists for this target");
      }

      throw error;
    }

    logEvent(
      LOG_EVENTS.campaignInvitation.created,
      {
        id: invitation.id,
        role: invitation.role,
        // By tag the account, by email only that it was one (the address stays out of the log).
        via: invitation.targetUserId === null ? "EMAIL" : "TAG",
        targetUserId: invitation.targetUserId,
      },
      { campaignId },
    );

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
      this.invitationsService.logChange("revoked", { invitationId: invitation.id, campaignId, reason: "mailFailed" });

      throw error;
    }

    // Only after the mail went out: an invitation taken back for a failed mail gets no letter.
    await this.invitationsService.announceCreated(invitation, actorId);

    return toCampaignInvitationResponse(
      invitation,
      target.userTag,
      invitation.characterId ? ((await this.invitationsService.characterNamesOf([invitation])).get(invitation.characterId) ?? null) : null,
    );
  }
}

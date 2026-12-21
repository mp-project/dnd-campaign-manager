import type { RequestContext } from "#core/http/requestContext";
import {
  type MyCampaignInvitationListResponseDto,
  toMyCampaignInvitationListResponse,
} from "#src/modules/campaign-invitations/domain/dto/ResponseCampaignInvitationDto";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";
import { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";

/**
 * Lists the pending invitations addressed to the current user (by user id, or by email once the
 * address is verified), with who invited them and what they need to decide: the campaign's
 * description, ruleset and picture, and the prepared character.
 */
export class ListMyCampaignInvitationsUseCase {
  constructor(
    private readonly invitationsService: CampaignInvitationsService,
    private readonly rulesets: RulesetModuleDependencies["service"],
    private readonly media: MediaModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext): Promise<MyCampaignInvitationListResponseDto> {
    const user = await this.invitationsService.requireAuthenticatedUser(context);
    const { db, repository } = this.invitationsService;
    // Expired ones are left out by the query; marking them is the campaign's list's business.
    const now = new Date();

    const invitations = await repository.listPendingForUser(db, {
      userId: user.id,
      // Only a verified address may see invitations sent to it.
      email: user.emailVerifiedAt ? user.email.toLowerCase() : null,
      now,
    });

    // Invitations of read-only campaigns can't be answered: they are left out like expired ones.
    const open = await this.invitationsService.withoutMemberships(await this.invitationsService.openOnly(invitations, now), user.id);

    const described = await this.invitationsService.describeForInvitee(open);
    const [rulesets, pictures, characterNames] = await Promise.all([
      this.rulesets.listSummaries(db, { ids: described.map((entry) => entry.rulesetId) }),
      this.media.campaignPictureLinks([...new Set(open.map((invitation) => invitation.campaignId))]),
      this.invitationsService.characterNamesOf(open),
    ]);
    const rulesetOf = new Map(rulesets.map(({ id, name, editionYear }) => [id, { name, editionYear }]));

    return toMyCampaignInvitationListResponse(
      described.map((entry) => ({
        ...entry,
        ruleset: rulesetOf.get(entry.rulesetId) ?? null,
        picture: pictures.get(entry.invitation.campaignId) ?? null,
        characterName: entry.invitation.characterId ? (characterNames.get(entry.invitation.characterId) ?? null) : null,
      })),
    );
  }
}

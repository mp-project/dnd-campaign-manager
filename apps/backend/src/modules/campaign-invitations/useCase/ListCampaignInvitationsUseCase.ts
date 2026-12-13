import type { RequestContext } from "#core/http/requestContext";
import {
  type CampaignInvitationListResponseDto,
  toCampaignInvitationListResponse,
} from "#src/modules/campaign-invitations/domain/dto/ResponseCampaignInvitationDto";
import { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";

/**
 * Lists the open invitations of a campaign. A read writes nothing: expired ones are left out by
 * `expiresAt`, their stored status changes only where it matters (creating, accepting).
 */
export class ListCampaignInvitationsUseCase {
  constructor(private readonly invitationsService: CampaignInvitationsService) {}

  async execute(
    context: RequestContext,
    campaignId: string,
  ): Promise<CampaignInvitationListResponseDto> {
    await this.invitationsService.assertOwnerOrSysAdmin(context, campaignId);
    const { db, repository } = this.invitationsService;
    const invitations = await repository.listPendingByCampaign(db, campaignId, new Date());
    const userTagById = await this.invitationsService.listUserTagsById(
      invitations.flatMap((invitation) =>
        invitation.targetUserId ? [invitation.targetUserId] : [],
      ),
    );

    return toCampaignInvitationListResponse(invitations, userTagById, await this.invitationsService.characterNamesOf(invitations));
  }
}

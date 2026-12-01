import type { RequestContext } from "#core/http/requestContext";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";

/**
 * Declines an invitation of the account's own list, by id. The rules live in
 * `CampaignInvitationsService.declineInvitation`, shared with declining by the email's token.
 */
export class DeclineMyCampaignInvitationUseCase {
  constructor(private readonly invitationsService: CampaignInvitationsService) {}

  async execute(context: RequestContext, invitationId: string): Promise<void> {
    const service = this.invitationsService;
    await service.declineInvitation(context, (tx) => service.repository.findByIdForUpdate(tx, invitationId));
  }
}

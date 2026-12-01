import type { RequestContext } from "#core/http/requestContext";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";

/**
 * Declines an invitation by the one-time token of its email, for the signed-in account it is
 * addressed to (an existing account; without one, an invitation is simply left). The rules live in
 * `CampaignInvitationsService.declineInvitation`, shared with declining from the account's own list.
 */
export class DeclineCampaignInvitationUseCase {
  constructor(private readonly invitationsService: CampaignInvitationsService) {}

  async execute(context: RequestContext, token: string): Promise<void> {
    const service = this.invitationsService;
    await service.declineInvitation(context, (tx) =>
      service.repository.findByTokenHashForUpdate(tx, service.hashToken(token)),
    );
  }
}

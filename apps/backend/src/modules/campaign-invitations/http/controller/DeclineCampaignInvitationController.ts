import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { AcceptCampaignInvitationSchema } from "#src/modules/campaign-invitations/domain/dto/RequestCampaignInvitationDto";
import type { DeclineCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/DeclineCampaignInvitationUseCase";

export class DeclineCampaignInvitationController extends AbstractController {
  constructor(private readonly declineCampaignInvitationUseCase: DeclineCampaignInvitationUseCase) {
    super();
  }

  handle = async (request: { body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const body = AcceptCampaignInvitationSchema.parse(request.body);

      await this.declineCampaignInvitationUseCase.execute(request.requestContext, body.token);

      return this.noContent();
    });
}

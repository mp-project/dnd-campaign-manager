import { AbstractController } from "#core/http/controller/AbstractController";
import { PreviewCampaignInvitationSchema } from "#src/modules/campaign-invitations/domain/dto/PreviewCampaignInvitationDto";
import type { PreviewCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/PreviewCampaignInvitationUseCase";

export class PreviewCampaignInvitationController extends AbstractController {
  constructor(private readonly previewCampaignInvitationUseCase: PreviewCampaignInvitationUseCase) {
    super();
  }

  handle = async (request: { body: unknown }) =>
    this.execute(async () => {
      const body = PreviewCampaignInvitationSchema.parse(request.body);

      return this.ok(await this.previewCampaignInvitationUseCase.execute(body.token));
    });
}

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignBackgroundParamsSchema } from "#src/modules/backgrounds/domain/dto/RequestBackgroundDto";
import { BackgroundLifecycleCommandSchema } from "#src/modules/backgrounds/domain/dto/UpdateBackgroundDto";
import type { RestoreBackgroundUseCase } from "#src/modules/backgrounds/useCase/RestoreBackgroundUseCase";

export class RestoreBackgroundController extends AbstractController {
  constructor(private readonly useCase: RestoreBackgroundUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId, backgroundId } = RequestCampaignBackgroundParamsSchema.parse(request.params);
      const command = BackgroundLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, {
        campaignId: campaignId ?? null,
        backgroundId,
        command,
      }));
    });
}

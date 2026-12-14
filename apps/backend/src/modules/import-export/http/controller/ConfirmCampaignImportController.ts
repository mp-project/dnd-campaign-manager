import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportParamsSchema, ConfirmCampaignImportSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { ConfirmCampaignImportUseCase } from "#src/modules/import-export/useCase/ConfirmCampaignImportUseCase";

export class ConfirmCampaignImportController extends AbstractController {
  constructor(private readonly useCase: ConfirmCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportParamsSchema.parse(request.params);
      const options = ConfirmCampaignImportSchema.parse(request.body);

      return this.accepted(await this.useCase.execute(request.requestContext, { ...params, options }));
    });
}

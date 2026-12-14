import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { DeleteCampaignImportUseCase } from "#src/modules/import-export/useCase/DeleteCampaignImportUseCase";

export class DeleteCampaignImportController extends AbstractController {
  constructor(private readonly useCase: DeleteCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportParamsSchema.parse(request.params);

      await this.useCase.execute(request.requestContext, params);
      return this.noContent();
    });
}

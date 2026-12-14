import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignExportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignExportDto";
import type { DeleteCampaignExportUseCase } from "#src/modules/import-export/useCase/DeleteCampaignExportUseCase";

export class DeleteCampaignExportController extends AbstractController {
  constructor(private readonly useCase: DeleteCampaignExportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignExportParamsSchema.parse(request.params);

      await this.useCase.execute(request.requestContext, params);
      return this.noContent();
    });
}

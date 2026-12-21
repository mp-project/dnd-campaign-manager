import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOwnCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { DeleteOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/DeleteOwnCampaignImportUseCase";

export class DeleteOwnCampaignImportController extends AbstractController {
  constructor(private readonly useCase: DeleteOwnCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      await this.useCase.execute(request.requestContext, RequestOwnCampaignImportParamsSchema.parse(request.params));

      return this.noContent();
    });
}

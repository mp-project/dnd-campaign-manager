import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { CompleteCampaignImportUploadUseCase } from "#src/modules/import-export/useCase/CompleteCampaignImportUploadUseCase";

export class CompleteCampaignImportUploadController extends AbstractController {
  constructor(private readonly useCase: CompleteCampaignImportUploadUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportParamsSchema.parse(request.params);

      return this.accepted(await this.useCase.execute(request.requestContext, params));
    });
}

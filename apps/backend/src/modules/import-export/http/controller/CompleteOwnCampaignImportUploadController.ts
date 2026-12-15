import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOwnCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { CompleteOwnCampaignImportUploadUseCase } from "#src/modules/import-export/useCase/CompleteOwnCampaignImportUploadUseCase";

export class CompleteOwnCampaignImportUploadController extends AbstractController {
  constructor(private readonly useCase: CompleteOwnCampaignImportUploadUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.accepted(await this.useCase.execute(request.requestContext, RequestOwnCampaignImportParamsSchema.parse(request.params))),
    );
}

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOwnCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { GetOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/GetOwnCampaignImportUseCase";

export class GetOwnCampaignImportController extends AbstractController {
  constructor(private readonly useCase: GetOwnCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext, RequestOwnCampaignImportParamsSchema.parse(request.params))));
}

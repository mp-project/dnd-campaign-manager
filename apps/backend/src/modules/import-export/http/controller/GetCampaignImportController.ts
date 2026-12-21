import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { GetCampaignImportUseCase } from "#src/modules/import-export/useCase/GetCampaignImportUseCase";

export class GetCampaignImportController extends AbstractController {
  constructor(private readonly useCase: GetCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}

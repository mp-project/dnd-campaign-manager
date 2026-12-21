import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportTemplateParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { GetCampaignImportTemplateUseCase } from "#src/modules/import-export/useCase/GetCampaignImportTemplateUseCase";

export class GetCampaignImportTemplateController extends AbstractController {
  constructor(private readonly useCase: GetCampaignImportTemplateUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportTemplateParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignExportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignExportDto";
import type { GetCampaignExportLinkUseCase } from "#src/modules/import-export/useCase/GetCampaignExportLinkUseCase";

export class GetCampaignExportLinkController extends AbstractController {
  constructor(private readonly useCase: GetCampaignExportLinkUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignExportParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateCampaignExportSchema } from "#src/modules/import-export/domain/dto/CreateCampaignExportDto";
import { RequestCampaignExportsParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignExportDto";
import type { CreateCampaignExportUseCase } from "#src/modules/import-export/useCase/CreateCampaignExportUseCase";

export class CreateCampaignExportController extends AbstractController {
  constructor(private readonly useCase: CreateCampaignExportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignExportsParamsSchema.parse(request.params);
      const body = CreateCampaignExportSchema.parse(request.body);

      return this.accepted(await this.useCase.execute(request.requestContext, { ...params, ...body }));
    });
}

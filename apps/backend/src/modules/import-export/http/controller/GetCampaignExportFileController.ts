import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignExportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignExportDto";
import type { GetCampaignExportFileUseCase } from "#src/modules/import-export/useCase/GetCampaignExportFileUseCase";

export class GetCampaignExportFileController extends AbstractController {
  constructor(private readonly useCase: GetCampaignExportFileUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignExportParamsSchema.parse(request.params);
      const file = await this.useCase.execute(request.requestContext, params);

      return this.ok(file.stream, file.headers);
    });
}

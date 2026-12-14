import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportsParamsSchema, CreateCampaignImportSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { CreateCampaignImportUseCase } from "#src/modules/import-export/useCase/CreateCampaignImportUseCase";

export class CreateCampaignImportController extends AbstractController {
  constructor(private readonly useCase: CreateCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportsParamsSchema.parse(request.params);
      const body = CreateCampaignImportSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { ...params, ...body }));
    });
}

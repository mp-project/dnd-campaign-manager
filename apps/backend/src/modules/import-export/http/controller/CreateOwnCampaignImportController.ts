import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateOwnCampaignImportSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { CreateOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/CreateOwnCampaignImportUseCase";

export class CreateOwnCampaignImportController extends AbstractController {
  constructor(private readonly useCase: CreateOwnCampaignImportUseCase) {
    super();
  }

  handle = async (request: { body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => this.created(await this.useCase.execute(request.requestContext, CreateOwnCampaignImportSchema.parse(request.body))));
}

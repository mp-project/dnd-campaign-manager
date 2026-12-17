import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateOfficialCampaignSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { CreateOfficialCampaignUseCase } from "#src/modules/official/useCase/CreateOfficialCampaignUseCase";

export class CreateOfficialCampaignController extends AbstractController {
  constructor(private readonly useCase: CreateOfficialCampaignUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext; body: unknown }) =>
    this.execute(async () =>
      this.created(await this.useCase.execute(request.requestContext, CreateOfficialCampaignSchema.parse(request.body))),
    );
}

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ChooseWritableCampaignsSchema } from "#src/modules/campaigns/domain/dto/WritableCampaignsDto";
import type { ChooseWritableCampaignsUseCase } from "#src/modules/campaigns/useCase/ChooseWritableCampaignsUseCase";

export class ChooseWritableCampaignsController extends AbstractController {
  constructor(private readonly useCase: ChooseWritableCampaignsUseCase) {
    super();
  }

  handle = async (request: { body: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.ok(await this.useCase.execute(request.requestContext, ChooseWritableCampaignsSchema.parse(request.body))),
    );
}

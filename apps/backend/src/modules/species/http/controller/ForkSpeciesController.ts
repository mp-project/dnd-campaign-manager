import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ForkSpeciesSchema } from "#src/modules/species/domain/dto/CreateSpeciesDto";
import { RequestCampaignSpeciesParamsSchema } from "#src/modules/species/domain/dto/RequestSpeciesDto";
import type { ForkSpeciesUseCase } from "#src/modules/species/useCase/ForkSpeciesUseCase";

export class ForkSpeciesController extends AbstractController {
  constructor(private readonly useCase: ForkSpeciesUseCase) {
    super();
  }

  handle = async (request: {
    params: unknown;
    body: unknown;
    requestContext: RequestContext;
  }) =>
    this.execute(async () => {
      const params = RequestCampaignSpeciesParamsSchema.parse(request.params);
      const command = ForkSpeciesSchema.parse(request.body ?? {});

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}

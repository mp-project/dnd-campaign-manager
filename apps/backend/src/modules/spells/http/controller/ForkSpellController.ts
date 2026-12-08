import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ForkSpellSchema } from "#src/modules/spells/domain/dto/CreateSpellDto";
import { RequestCampaignSpellParamsSchema } from "#src/modules/spells/domain/dto/RequestSpellDto";
import type { ForkSpellUseCase } from "#src/modules/spells/useCase/ForkSpellUseCase";

export class ForkSpellController extends AbstractController {
  constructor(private readonly useCase: ForkSpellUseCase) {
    super();
  }

  handle = async (request: {
    params: unknown;
    body: unknown;
    requestContext: RequestContext;
  }) =>
    this.execute(async () => {
      const params = RequestCampaignSpellParamsSchema.parse(request.params);
      const command = ForkSpellSchema.parse(request.body ?? {});

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}

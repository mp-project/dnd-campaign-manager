import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { GrantMilestoneSchema } from "#src/modules/characters/domain/dto/ProgressDto";
import { RequestCharactersParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { GrantMilestoneUseCase } from "#src/modules/characters/useCase/GrantMilestoneUseCase";

export class GrantMilestoneController extends AbstractController {
  constructor(private readonly useCase: GrantMilestoneUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCharactersParamsSchema.parse(request.params);
      const command = GrantMilestoneSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}

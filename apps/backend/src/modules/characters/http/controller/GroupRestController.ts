import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { GroupRestSchema } from "#src/modules/characters/domain/dto/GroupRestDto";
import { RequestCharactersParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { GroupRestUseCase } from "#src/modules/characters/useCase/GroupRestUseCase";

export class GroupRestController extends AbstractController {
  constructor(private readonly useCase: GroupRestUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCharactersParamsSchema.parse(request.params);
      const command = GroupRestSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { AwardExperienceSchema } from "#src/modules/characters/domain/dto/ProgressDto";
import { RequestCharactersParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { AwardExperienceUseCase } from "#src/modules/characters/useCase/AwardExperienceUseCase";

export class AwardExperienceController extends AbstractController {
  constructor(private readonly useCase: AwardExperienceUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCharactersParamsSchema.parse(request.params);
      const command = AwardExperienceSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}

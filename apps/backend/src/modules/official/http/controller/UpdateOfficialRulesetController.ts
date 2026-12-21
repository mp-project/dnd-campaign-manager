import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOfficialRulesetParamsSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { UpdateOfficialRulesetUseCase } from "#src/modules/official/useCase/UpdateOfficialRulesetUseCase";

export class UpdateOfficialRulesetController extends AbstractController {
  constructor(private readonly useCase: UpdateOfficialRulesetUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { rulesetId } = RequestOfficialRulesetParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, rulesetId, request.body));
    });
}

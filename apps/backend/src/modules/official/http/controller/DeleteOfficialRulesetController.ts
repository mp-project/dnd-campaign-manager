import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOfficialRulesetParamsSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { DeleteOfficialRulesetUseCase } from "#src/modules/official/useCase/DeleteOfficialRulesetUseCase";

export class DeleteOfficialRulesetController extends AbstractController {
  constructor(private readonly useCase: DeleteOfficialRulesetUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { rulesetId } = RequestOfficialRulesetParamsSchema.parse(request.params);

      await this.useCase.execute(request.requestContext, rulesetId);
      return this.noContent();
    });
}

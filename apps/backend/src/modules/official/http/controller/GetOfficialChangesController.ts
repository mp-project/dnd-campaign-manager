import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOfficialRulesetParamsSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { GetOfficialChangesUseCase } from "#src/modules/official/useCase/GetOfficialChangesUseCase";

export class GetOfficialChangesController extends AbstractController {
  constructor(private readonly useCase: GetOfficialChangesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { rulesetId } = RequestOfficialRulesetParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, rulesetId));
    });
}

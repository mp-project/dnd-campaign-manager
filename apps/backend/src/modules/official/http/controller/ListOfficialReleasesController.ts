import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOfficialRulesetParamsSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { ListOfficialReleasesUseCase } from "#src/modules/official/useCase/ListOfficialReleasesUseCase";

export class ListOfficialReleasesController extends AbstractController {
  constructor(private readonly useCase: ListOfficialReleasesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { rulesetId } = RequestOfficialRulesetParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, rulesetId));
    });
}

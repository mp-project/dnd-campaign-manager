import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  CreateOfficialReleaseSchema,
  RequestOfficialRulesetParamsSchema,
} from "#src/modules/official/domain/dto/OfficialDto";
import type { CreateOfficialReleaseUseCase } from "#src/modules/official/useCase/CreateOfficialReleaseUseCase";

export class CreateOfficialReleaseController extends AbstractController {
  constructor(private readonly useCase: CreateOfficialReleaseUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { rulesetId } = RequestOfficialRulesetParamsSchema.parse(request.params);
      const body = CreateOfficialReleaseSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, rulesetId, body));
    });
}

import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { CreateOfficialRulesetUseCase } from "#src/modules/official/useCase/CreateOfficialRulesetUseCase";

export class CreateOfficialRulesetController extends AbstractController {
  constructor(private readonly useCase: CreateOfficialRulesetUseCase) {
    super();
  }

  handle = async (request: { body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => this.created(await this.useCase.execute(request.requestContext, request.body)));
}

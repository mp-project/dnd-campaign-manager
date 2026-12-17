import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListOfficialRulesetsUseCase } from "#src/modules/official/useCase/ListOfficialRulesetsUseCase";

export class ListOfficialRulesetsController extends AbstractController {
  constructor(private readonly useCase: ListOfficialRulesetsUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}

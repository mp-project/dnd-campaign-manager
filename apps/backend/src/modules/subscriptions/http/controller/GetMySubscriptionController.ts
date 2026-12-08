import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { GetMySubscriptionUseCase } from "#src/modules/subscriptions/useCase/GetMySubscriptionUseCase";

export class GetMySubscriptionController extends AbstractController {
  constructor(private readonly useCase: GetMySubscriptionUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}

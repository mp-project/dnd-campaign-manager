import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import type { GetPushTokenUseCase } from "#src/modules/notifications/useCase/GetPushTokenUseCase";

export class GetPushTokenController extends AbstractController {
  constructor(private readonly useCase: GetPushTokenUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () =>
      this.ok(this.useCase.execute(request.requestContext), { "cache-control": "no-store" }),
    );
}

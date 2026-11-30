import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import type { CountUnreadNotificationsUseCase } from "#src/modules/notifications/useCase/CountUnreadNotificationsUseCase";

export class CountUnreadNotificationsController extends AbstractController {
  constructor(private readonly useCase: CountUnreadNotificationsUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}

import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import type { ReadAllNotificationsUseCase } from "#src/modules/notifications/useCase/ReadAllNotificationsUseCase";

export class ReadAllNotificationsController extends AbstractController {
  constructor(private readonly useCase: ReadAllNotificationsUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}

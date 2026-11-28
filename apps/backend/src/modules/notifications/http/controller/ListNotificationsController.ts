import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestNotificationsQuerySchema } from "#src/modules/notifications/domain/dto/RequestNotificationDto";
import type { ListNotificationsUseCase } from "#src/modules/notifications/useCase/ListNotificationsUseCase";

export class ListNotificationsController extends AbstractController {
  constructor(private readonly useCase: ListNotificationsUseCase) {
    super();
  }

  handle = async (request: { query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const query = RequestNotificationsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, query));
    });
}

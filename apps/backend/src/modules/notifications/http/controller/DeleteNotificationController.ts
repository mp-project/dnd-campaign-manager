import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestNotificationParamsSchema } from "#src/modules/notifications/domain/dto/RequestNotificationDto";
import type { DeleteNotificationUseCase } from "#src/modules/notifications/useCase/DeleteNotificationUseCase";

export class DeleteNotificationController extends AbstractController {
  constructor(private readonly useCase: DeleteNotificationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { notificationId } = RequestNotificationParamsSchema.parse(request.params);
      await this.useCase.execute(request.requestContext, notificationId);

      return this.noContent();
    });
}

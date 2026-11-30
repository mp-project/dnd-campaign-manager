import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestNotificationParamsSchema } from "#src/modules/notifications/domain/dto/RequestNotificationDto";
import type { ArchiveNotificationUseCase } from "#src/modules/notifications/useCase/ArchiveNotificationUseCase";

export class ArchiveNotificationController extends AbstractController {
  constructor(private readonly useCase: ArchiveNotificationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { notificationId } = RequestNotificationParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, notificationId));
    });
}

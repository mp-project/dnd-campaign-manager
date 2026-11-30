import type { RequestContext } from "#core/http/requestContext";
import type { ResponsePushTokenDto } from "#src/modules/notifications/domain/dto/PushTokenDto";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/**
 * A Beams token for the signed-in account, so its browser receives the account's push messages.
 * Only for the own account: the id comes from the session, never from the request.
 */
export class GetPushTokenUseCase {
  constructor(private readonly service: NotificationsService) {}

  execute(context: RequestContext): ResponsePushTokenDto {
    return { token: this.service.pushTokenFor(context) };
  }
}

import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { type ResponseMeDto, toMeResponse } from "#src/modules/users/domain/dto/ResponseUsersDto";
import { UsersService } from "#src/modules/users/service/UsersService";

/** The account closed the test-phase note: noted with the time of the first close, later ones change nothing. */
export class SeeBetaNoticeUseCase {
  constructor(private readonly usersService: UsersService) {}

  async execute(context: RequestContext): Promise<ResponseMeDto> {
    const { repository, transactionManager } = this.usersService;
    const actorId = this.usersService.assertAuthenticated(context);

    const { aggregate, seen } = await transactionManager.inTransaction(async (tx) => {
      const first = await repository.updateBetaNoticeSeen(tx, { userId: actorId, at: new Date() });
      const result = await repository.findAggregate(tx, actorId, actorId);

      if (!result) {
        throw new NotFoundError("User not found");
      }

      return { aggregate: result, seen: first };
    });

    if (seen) logEvent(LOG_EVENTS.account.betaNoticeSeen, { id: actorId });

    return toMeResponse(aggregate, this.usersService.listEffectiveGlobalPermissions(context));
  }
}

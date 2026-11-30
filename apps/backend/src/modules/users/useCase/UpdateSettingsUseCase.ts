import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import {
  type ResponseMeDto,
  toMeResponse,
} from "#src/modules/users/domain/dto/ResponseUsersDto";
import type { UpdateSettingsDto } from "#src/modules/users/domain/dto/UpdateSettingsDto";
import { UsersService } from "#src/modules/users/service/UsersService";

export class UpdateSettingsUseCase {
  constructor(private readonly usersService: UsersService) {}

  async execute(context: RequestContext, input: UpdateSettingsDto): Promise<ResponseMeDto> {
    const { repository, transactionManager } = this.usersService;
    const actorId = this.usersService.assertAuthenticated(context);

    const aggregate = await transactionManager.inTransaction(async (tx) => {
      const current = await repository.findById(tx, actorId);

      if (!current) {
        throw new NotFoundError("User not found");
      }

      await repository.updateSettings(tx, {
        userId: actorId,
        actorId,
        patch: input,
      });

      const result = await repository.findAggregate(tx, actorId, actorId);

      if (!result) {
        throw new NotFoundError("User not found");
      }

      return result;
    });

    logEvent(LOG_EVENTS.account.settingsUpdated, { id: actorId, fields: Object.keys(input) });

    return toMeResponse(aggregate, this.usersService.listEffectiveGlobalPermissions(context));
  }
}

import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { TERMS_VERSION } from "#core/legal/terms";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { AcceptTermsDto } from "#src/modules/users/domain/dto/AcceptTermsDto";
import { type ResponseMeDto, toMeResponse } from "#src/modules/users/domain/dto/ResponseUsersDto";
import { UsersService } from "#src/modules/users/service/UsersService";

/**
 * The account agrees to the terms of use as they stand: only to the current version (409
 * `termsOutdated` for an older one, e.g. from an old letter), noted with the time once per version.
 */
export class AcceptTermsUseCase {
  constructor(private readonly usersService: UsersService) {}

  async execute(context: RequestContext, input: AcceptTermsDto): Promise<ResponseMeDto> {
    const { repository, transactionManager } = this.usersService;
    const actorId = this.usersService.assertAuthenticated(context);

    if (input.version !== TERMS_VERSION) {
      throw new ConflictError("These terms of use are no longer the current ones", { reason: "termsOutdated" });
    }

    const { aggregate, accepted } = await transactionManager.inTransaction(async (tx) => {
      const current = await repository.findById(tx, actorId);

      if (!current) {
        throw new NotFoundError("User not found");
      }

      const fresh = current.termsAcceptedVersion !== TERMS_VERSION;

      if (fresh) {
        await repository.updateTermsAcceptance(tx, { userId: actorId, version: TERMS_VERSION, at: new Date() });
      }

      const result = await repository.findAggregate(tx, actorId, actorId);

      if (!result) {
        throw new NotFoundError("User not found");
      }

      return { aggregate: result, accepted: fresh };
    });

    if (accepted) logEvent(LOG_EVENTS.account.termsAccepted, { id: actorId, version: TERMS_VERSION });

    return toMeResponse(aggregate, this.usersService.listEffectiveGlobalPermissions(context));
  }
}

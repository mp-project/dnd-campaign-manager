import type { RequestContext } from "#core/http/requestContext";
import { SYSTEM_ROLE } from "#core/permissions/roles";
import type { RequestUsersDto } from "#src/modules/users/domain/dto/RequestUsersDto";
import {
  type ResponseReadableUserListDto,
  toReadableUserListResponse,
} from "#src/modules/users/domain/dto/ResponseUsersDto";
import { UsersService } from "#src/modules/users/service/UsersService";

/** Shortest search term for people who aren't system admins. */
export const MIN_USER_SEARCH_LENGTH = 2;

/**
 * System admins get the full view of every user; everyone else the reduced view of active USER
 * accounts, and only as answer to a search of at least two characters over display name and user
 * tag (never email addresses), so the route can't be used to list every account or to tell which
 * accounts are locked or disabled.
 */
export class ListUsersUseCase {
  constructor(private readonly usersService: UsersService) {}

  async execute(
    context: RequestContext,
    filter: RequestUsersDto["listQuery"],
  ): Promise<ResponseReadableUserListDto> {
    const { db, repository } = this.usersService;
    this.usersService.assertAuthenticated(context);

    const canReadFull = this.usersService.canReadAllUsers(context);

    if (!canReadFull && (filter.search?.length ?? 0) < MIN_USER_SEARCH_LENGTH) {
      return toReadableUserListResponse([], false, filter.limit, 0);
    }

    const visibleFilter: RequestUsersDto["listQuery"] = canReadFull
      ? filter
      : {
          ...filter,
          systemRole: SYSTEM_ROLE.USER,
          status: "ACTIVE",
          includeDisabled: false,
        };

    const options = { searchEmail: canReadFull };
    const [items, total] = await Promise.all([
      repository.list(db, visibleFilter, options),
      repository.count(db, visibleFilter, options),
    ]);

    return toReadableUserListResponse(items, canReadFull, filter.limit, total);
  }
}

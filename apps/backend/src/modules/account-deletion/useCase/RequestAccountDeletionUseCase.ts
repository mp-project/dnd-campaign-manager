import { UnauthorizedError, ValidationError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { AuthModuleDependencies } from "#src/modules/auth/index";
import type { RequestAccountDeletionDto } from "#src/modules/account-deletion/domain/dto/RequestAccountDeletionDto";
import type { UsersModuleDependencies } from "#src/modules/users/index";

/**
 * The account asks to be deleted: blocked at once (the next request is refused, open connections
 * end), its content and profile go with the next run of `accounts.deletion`. Nothing to undo.
 */
export class RequestAccountDeletionUseCase {
  constructor(
    private readonly accounts: AuthModuleDependencies["accounts"],
    private readonly users: UsersModuleDependencies["useCases"]["getOneUserBy"],
  ) {}

  async execute(context: RequestContext, input: RequestAccountDeletionDto): Promise<void> {
    const actorId = context.actorId;

    if (!actorId || context.viewAs) throw new UnauthorizedError("Sign in to delete your account");

    const account = await this.users.execute({ userId: actorId });

    if (!account) throw new UnauthorizedError("Sign in to delete your account");
    if (account.displayName !== input.confirmName) {
      throw new ValidationError("The name does not match the account", { reason: "confirmName" });
    }

    await this.accounts.requestDeletion(actorId, "self");
  }
}

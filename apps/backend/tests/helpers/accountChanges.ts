import type { FastifyInstance } from "fastify";

import { authorized } from "#core/history/authorization";
import { runWithLogContext } from "#core/log/logContext";
import type { SystemRole } from "#core/permissions/roles";
import { appContainerOf } from "#src/app";
import type { users } from "#src/modules/users/domain/entities/UsersTable";
import { trackedUser, USER_ACTIONS } from "#src/modules/users/history/TrackedUser";

type AccountChange = Partial<Pick<typeof users.$inferSelect, "systemRole" | "status" | "displayName">>;

/**
 * Stands in for the admin website's account management: writes a change through the history with
 * `trackedUser`, as it does, so tests see what follows here (the cached account dropped, the log
 * line, the history's rights) without the admin website. Its rules are not repeated here.
 */
export function accountChanges(app: FastifyInstance) {
  return {
    change(
      actor: { actorId: string; systemRole: SystemRole },
      userId: string,
      set: AccountChange,
      action: string = set.status === "DISABLED" ? USER_ACTIONS.disable : USER_ACTIONS.update,
    ): Promise<void> {
      const context = { userId: actor.actorId, actorType: "user" as const, systemRole: actor.systemRole };

      return runWithLogContext(context, () =>
        appContainerOf(app).requirePort("history").runAction(
          { action, context: actor, authorize: async () => authorized() },
          async (scope) => {
            await scope.change(trackedUser, userId, async () => ({ set }));
          },
        ),
      );
    },
  };
}

import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { SessionBaseSchema, timesProblem } from "#src/modules/sessions/domain/dto/BaseSessionDto";
import { sessions } from "#src/modules/sessions/domain/entities/SessionsTable";
import type { SessionRow } from "#src/modules/sessions/domain/repository/SessionsRepository";

export const SESSION_ENTITY_TYPE = "session";

export const SESSION_ACTIONS = actionNames(ACTION_EVENTS.session);

/** Actions game masters may undo in the history of the session's asset: changes that touch the asset. */
export const SESSION_ASSET_ACTIONS: readonly string[] = [
  SESSION_ACTIONS.update,
  SESSION_ACTIONS.delete,
  SESSION_ACTIONS.restore,
];

type TrackedSessionDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a session whose asset is archived. */
  assertChangeable(row: SessionRow, db: AppDatabase): Promise<void>;
};

/**
 * History rules of sessions: game master and editors plan them, so only they read the history. Name
 * and summary are fields of the asset and follow its rights. What the participants were told can't
 * be taken back through the history: state, invitation, the list of participants and the sharing
 * of the protocol change only forwards (calling off and closing are final), so undoing never
 * invites, uninvites or shows anybody something silently.
 */
export function createTrackedSession(deps: TrackedSessionDeps) {
  return defineTrackedEntity({
    type: SESSION_ENTITY_TYPE,
    table: sessions,
    baseSchema: SessionBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<SessionRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    // The state and the times it changed only make sense together.
    groups: [["state", "invitedAt", "startedAt", "cancelledAt", "playedAt"]],
    fields: {
      state: field.value({ revertible: false }),
      invitedAt: field.value({ revertible: false }),
      startedAt: field.value({ revertible: false, addedLater: true }),
      cancelledAt: field.value({ revertible: false }),
      playedAt: field.value({ revertible: false }),
      // Sharing decides what the participants read.
      protocolShared: field.value({ revertible: false }),
      playedMinutes: field.value(),
      // Attendees read the played session (visibility provider), so undoing never grants or takes that silently.
      attendeeIds: field.value({ revertible: false }),
      recap: field.value({ history: "low" }),
      protocol: field.value({ history: "low" }),
      participantIds: field.value({ revertible: false }),
      startsAt: field.value(),
      endsAt: field.value(),
      mode: field.value(),
      place: field.value(),
      replyBy: field.value(),
      startSectionAssetId: field.value(),
      preparedAssetIds: field.value(),
      // Long texts, so fewer versions are kept.
      announcement: field.value({ history: "low" }),
      agenda: field.value({ history: "low" }),
      invitationMessage: field.value({ history: "low" }),
      // Set once when the session is created.
      number: field.ignore(),
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    validate: (next) => {
      const problem = timesProblem(next);

      if (problem) {
        throw new ValidationError("The session is invalid", [{ path: [problem.path], message: problem.message }]);
      }
    },
    guard: async (next, current, db) => {
      if (current?.state === "CANCELLED") {
        throw new ConflictError("A called-off session isn't changed any more", { reason: "cancelled" });
      }

      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedSession = ReturnType<typeof createTrackedSession>;

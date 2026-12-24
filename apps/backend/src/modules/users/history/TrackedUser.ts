import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import { users } from "#src/modules/users/domain/entities/UsersTable";

const USER_ENTITY_TYPE = "user";

export const USER_ACTIONS = actionNames(ACTION_EVENTS.user);

/**
 * History rules of a user. It only covers what administrators change in the admin website, which
 * writes through this definition and shows the history itself; the own profile and everything in
 * the auth module are written directly, so entries can have gaps in their versions. In this app
 * nobody reads, undoes or restores it, administrators included (`hiddenFrom`): rights must not come
 * back that way, and the other fields keep no value.
 */
export const trackedUser = defineTrackedEntity({
  type: USER_ENTITY_TYPE,
  table: users,
  access: {
    read: () => false,
    hiddenFrom: () => true,
  },
  fields: {
    systemRole: field.value({ revertible: false }),
    status: field.value({ revertible: false }),
    displayName: field.account(),
    email: field.account(),
    username: field.account(),
    clerkUserId: field.ignore(),
    userTag: field.ignore(),
    emailVerifiedAt: field.ignore(),
    lastLoginAt: field.ignore(),
    deletionRequestedAt: field.value({ revertible: false, addedLater: true }),
    retainUntil: field.value({ addedLater: true }),
    retainReason: field.value({ addedLater: true }),
    anonymizedAt: field.ignore(),
    lockedUntil: field.value({ revertible: false, addedLater: true }),
    lockReason: field.value({ addedLater: true }),
    lockGround: field.value({ addedLater: true }),
    lockReported: field.value({ addedLater: true }),
    termsAcceptedVersion: field.ignore(),
    termsAcceptedAt: field.ignore(),
    betaNoticeSeenAt: field.ignore(),
  },
});

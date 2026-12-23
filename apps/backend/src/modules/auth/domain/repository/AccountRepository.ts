import { notifyAccountActivity } from "#core/events/adminChanges";
import { and, asc, count, eq, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";

import { toAuditActorId } from "#core/db/auditActor";
import type { AppDatabase } from "#core/db/pool";
import { SYSTEM_ROLE, type SystemRole } from "#core/permissions/roles";
import { accountSignIns } from "#src/modules/auth/domain/entities/AccountSignInsTable";
import { users, userSettings } from "#src/modules/users/domain/entities/UsersTable";

export type AccountRow = typeof users.$inferSelect;

/** What a deleted account is called wherever it still appears (history, revoked memberships). */
const DELETED_ACCOUNT_NAME = "Gelöschtes Konto";

/**
 * The auth module's writes to `users`: creating and linking local accounts for identities of the
 * provider and keeping the copied address in step. They have no history (see apps/backend/CLAUDE.md, History).
 */
export class AccountRepository {
  async createSignIn(db: AppDatabase, values: { userId: string; session: string; signedInAt: Date }): Promise<void> {
    await db.insert(accountSignIns).values(values);
    await notifyAccountActivity(db, [values.userId]);
  }

  async deleteSignInsBefore(db: AppDatabase, userId: string, before: Date): Promise<void> {
    await db.delete(accountSignIns).where(and(eq(accountSignIns.userId, userId), lt(accountSignIns.signedInAt, before)));
  }

  async findByClerkUserId(db: AppDatabase, clerkUserId: string): Promise<AccountRow | null> {
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.clerkUserId, clerkUserId), isNull(users.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async findByEmail(db: AppDatabase, email: string): Promise<AccountRow | null> {
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /**
   * Marks an account for deletion (blocked); an earlier request keeps its time. Not after the
   * erasure: the row is anonymous then.
   */
  async updateUnlessErased(
    db: AppDatabase,
    userId: string,
    set: Partial<Pick<AccountRow, "status" | "clerkUserId">>,
  ): Promise<void> {
    await db
      .update(users)
      .set({
        ...set,
        deletionRequestedAt: sql`coalesce(${users.deletionRequestedAt}, now())`,
        version: sql`${users.version} + 1`,
        updatedAt: new Date(),
        updatedBy: toAuditActorId(userId),
      })
      .where(and(eq(users.id, userId), isNull(users.deletedAt)));
  }

  /** Accounts asked to be deleted whose content is still there and no administrator keeps (`now`). */
  async listDueForErasure(db: AppDatabase, now: Date, limit: number): Promise<AccountRow[]> {
    return db
      .select()
      .from(users)
      .where(
        and(
          isNotNull(users.deletionRequestedAt),
          isNull(users.deletedAt),
          or(isNull(users.retainUntil), lte(users.retainUntil, now)),
        ),
      )
      .orderBy(asc(users.deletionRequestedAt))
      .limit(limit);
  }

  /** Deleted accounts whose retention ended: erased before `erasedBefore` and kept by nobody. */
  async listDueForAnonymizing(db: AppDatabase, erasedBefore: Date, now: Date, limit: number): Promise<AccountRow[]> {
    return db
      .select()
      .from(users)
      .where(
        and(
          isNotNull(users.deletionRequestedAt),
          lte(users.deletedAt, erasedBefore),
          isNull(users.anonymizedAt),
          or(isNull(users.retainUntil), lte(users.retainUntil, now)),
        ),
      )
      .orderBy(asc(users.deletedAt))
      .limit(limit);
  }

  /** Locks the account's row for the erasure and reads it again; null once it was erased. */
  async lockForErasure(db: AppDatabase, userId: string): Promise<AccountRow | null> {
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, userId), isNotNull(users.deletionRequestedAt), isNull(users.deletedAt)))
      .for("update");

    return row ?? null;
  }

  /**
   * The account's profile after its content went: no name, tag, provider link or role; the address
   * stays (blocked) until it is anonymized. `deletedAt` frees the address for a new account.
   */
  async eraseProfile(db: AppDatabase, userId: string, now: Date): Promise<void> {
    await db
      .update(users)
      .set({
        displayName: DELETED_ACCOUNT_NAME,
        username: "deleted",
        userTag: `deleted#${userId.replaceAll("-", "").slice(0, 24)}`,
        clerkUserId: null,
        systemRole: SYSTEM_ROLE.USER,
        status: "DISABLED",
        emailVerifiedAt: null,
        lastLoginAt: null,
        deletedAt: now,
        updatedAt: now,
        updatedBy: toAuditActorId(null),
        version: sql`${users.version} + 1`,
      })
      .where(eq(users.id, userId));
  }

  /** Removes the address and the sign-ins of a deleted account after its retention period. */
  async anonymize(db: AppDatabase, userId: string, now: Date): Promise<void> {
    await db.delete(accountSignIns).where(eq(accountSignIns.userId, userId));
    await db
      .update(users)
      .set({
        email: `${userId}@deleted.invalid`,
        termsAcceptedVersion: null,
        termsAcceptedAt: null,
        retainUntil: null,
        retainReason: null,
        anonymizedAt: now,
        updatedAt: now,
        version: sql`${users.version} + 1`,
      })
      .where(eq(users.id, userId));
  }

  async userTagExists(db: AppDatabase, userTag: string): Promise<boolean> {
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.userTag, userTag))
      .limit(1);

    return Boolean(row);
  }

  /** Accounts holding the role that can sign in (a disabled maintainer is no maintainer). */
  async countActiveWithRole(db: AppDatabase, systemRole: SystemRole): Promise<number> {
    const [row] = await db
      .select({ value: count() })
      .from(users)
      .where(and(eq(users.systemRole, systemRole), eq(users.status, "ACTIVE"), isNull(users.deletedAt)));

    return row?.value ?? 0;
  }

  /**
   * Inserts the account unless another request created it a moment before (any unique index:
   * provider id, address or tag); then nothing is returned and the caller reads it again.
   */
  async create(
    db: AppDatabase,
    input: {
      clerkUserId: string;
      email: string;
      emailVerifiedAt: Date | null;
      displayName: string;
      username: string;
      userTag: string;
      systemRole: SystemRole;
    },
  ): Promise<AccountRow | null> {
    const auditActorId = toAuditActorId(null);
    const [row] = await db
      .insert(users)
      .values({
        ...input,
        status: "ACTIVE",
        lastLoginAt: new Date(),
        createdBy: auditActorId,
        updatedBy: auditActorId,
      })
      .onConflictDoNothing()
      .returning();

    return row ?? null;
  }

  async createSettings(
    db: AppDatabase,
    input: { userId: string; locale: string | undefined; timezone: string | undefined },
  ): Promise<void> {
    const auditActorId = toAuditActorId(input.userId);

    await db.insert(userSettings).values({
      userId: input.userId,
      ...(input.locale ? { locale: input.locale } : {}),
      ...(input.timezone ? { timezone: input.timezone } : {}),
      createdBy: auditActorId,
      updatedBy: auditActorId,
    });
  }

  async update(
    db: AppDatabase,
    userId: string,
    set: Partial<
      Pick<
        AccountRow,
        | "clerkUserId"
        | "email"
        | "emailVerifiedAt"
        | "systemRole"
        | "status"
        | "lastLoginAt"
        | "deletedAt"
      >
    >,
  ): Promise<AccountRow | null> {
    // Noting a sign-in is bookkeeping: an administrator's change locked on the version must not
    // fail with 412 only because the person signed in meanwhile.
    const bookkeeping = Object.keys(set).every((key) => key === "lastLoginAt");
    const [row] = await db
      .update(users)
      .set(
        bookkeeping
          ? set
          : {
              ...set,
              version: sql`${users.version} + 1`,
              updatedAt: new Date(),
              updatedBy: toAuditActorId(userId),
            },
      )
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .returning();

    return row ?? null;
  }
}

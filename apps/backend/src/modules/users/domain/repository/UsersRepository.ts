import { and, asc, eq, inArray, isNull, lte, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { users, userSettings } from "#src/modules/users/domain/entities/UsersTable";
import type { UpdateMeDto } from "#src/modules/users/domain/dto/UpdateMeDto";
import type { UpdateSettingsDto } from "#src/modules/users/domain/dto/UpdateSettingsDto";
import { toAuditActorId } from "#core/db/auditActor";

export type UserRow = typeof users.$inferSelect;
export type UserSettingsRow = typeof userSettings.$inferSelect;

export type UserAggregate = {
  user: UserRow;
  settings: UserSettingsRow;
};

type UpdateProfilePatch = UpdateMeDto;
type UpdateSettingsPatch = UpdateSettingsDto;

export class UsersRepository {
  /** The one active system account (no sign-in; owns the official workbenches), if there is one. */
  async findSystemAccountId(db: AppDatabase): Promise<string | null> {
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.systemRole, "SYSTEM"), isNull(users.deletedAt)))
      .limit(1);

    return row?.id ?? null;
  }

  /** Creates the system account as migration 0007 does, unless one exists (its partial unique index). */
  async createSystemAccount(db: AppDatabase): Promise<void> {
    await db.execute(sql`
      with seed as (select gen_random_uuid() as id)
      insert into ${users} (id, created_by, updated_by, email, display_name, system_role, status, email_verified_at)
      select seed.id, seed.id, seed.id, 'system@questaria.invalid', 'System', 'SYSTEM', 'ACTIVE', now() from seed
      on conflict do nothing
    `);
  }

  async findById(db: AppDatabase, userId: string): Promise<UserRow | null> {
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);

    return rows[0] ?? null;
  }

  /** Locked accounts whose lock ran out by `now`, oldest end first. */
  async listExpiredLocks(db: AppDatabase, now: Date, limit: number): Promise<Pick<UserRow, "id" | "clerkUserId">[]> {
    return db
      .select({ id: users.id, clerkUserId: users.clerkUserId })
      .from(users)
      .where(and(eq(users.status, "LOCKED"), lte(users.lockedUntil, now), isNull(users.deletedAt)))
      .orderBy(asc(users.lockedUntil))
      .limit(limit);
  }

  async findByEmail(db: AppDatabase, email: string): Promise<UserRow | null> {
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);

    return rows[0] ?? null;
  }

  async findByUserTag(db: AppDatabase, userTag: string): Promise<UserRow | null> {
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.userTag, userTag.toLowerCase()), isNull(users.deletedAt)))
      .limit(1);

    return user ?? null;
  }

  async listPublicSummaries(
    db: AppDatabase,
    userIds: string[],
  ): Promise<Array<{ id: string; userTag: string; displayName: string }>> {
    if (userIds.length === 0) {
      return [];
    }

    return db
      .select({ id: users.id, userTag: users.userTag, displayName: users.displayName })
      .from(users)
      .where(and(inArray(users.id, userIds), isNull(users.deletedAt)));
  }

  async findSettingsByUserId(
    db: AppDatabase,
    userId: string,
  ): Promise<UserSettingsRow | null> {
    const rows = await db
      .select()
      .from(userSettings)
      .where(and(eq(userSettings.userId, userId), isNull(userSettings.deletedAt)))
      .limit(1);

    return rows[0] ?? null;
  }

  async findOrCreateSettings(
    db: AppDatabase,
    userId: string,
    actorId: string,
  ): Promise<UserSettingsRow> {
    const existing = await this.findSettingsByUserId(db, userId);

    if (existing) {
      return existing;
    }

    const auditActorId = toAuditActorId(actorId);

    const [created] = await db
      .insert(userSettings)
      .values({
        userId,
        locale: "de",
        timezone: "UTC",
        reducedMotion: false,
        createdBy: auditActorId,
        updatedBy: auditActorId,
      })
      // Another request may create them at the same moment; then that row is loaded below.
      .onConflictDoNothing()
      .returning();

    if (created) {
      return created;
    }

    const rowAfterCreate = await this.findSettingsByUserId(db, userId);

    if (!rowAfterCreate) {
      throw new Error("Failed to create default user settings");
    }

    return rowAfterCreate;
  }

  async updateProfile(
    db: AppDatabase,
    params: {
      userId: string;
      actorId: string;
      patch: UpdateProfilePatch;
    },
  ): Promise<UserRow | null> {
    const updateInput: Partial<typeof users.$inferInsert> = {};

    if (params.patch.displayName !== undefined) {
      updateInput.displayName = params.patch.displayName;
    }

    const auditActorId = toAuditActorId(params.actorId);

    const [updated] = await db
      .update(users)
      .set({
        ...updateInput,
        version: sql`${users.version} + 1`,
        updatedAt: new Date(),
        updatedBy: auditActorId,
      })
      .where(and(eq(users.id, params.userId), isNull(users.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Notes that the account agreed to a version of the terms of use. */
  async updateTermsAcceptance(db: AppDatabase, params: { userId: string; version: string; at: Date }): Promise<void> {
    await db
      .update(users)
      .set({ termsAcceptedVersion: params.version, termsAcceptedAt: params.at })
      .where(and(eq(users.id, params.userId), isNull(users.deletedAt)));
  }

  /** Notes when the account closed the test-phase note, the first time only. */
  async updateBetaNoticeSeen(db: AppDatabase, params: { userId: string; at: Date }): Promise<boolean> {
    const updated = await db
      .update(users)
      .set({ betaNoticeSeenAt: params.at })
      .where(and(eq(users.id, params.userId), isNull(users.deletedAt), isNull(users.betaNoticeSeenAt)))
      .returning({ id: users.id });

    return updated.length > 0;
  }

  async updateSettings(
    db: AppDatabase,
    params: {
      userId: string;
      actorId: string;
      patch: UpdateSettingsPatch;
    },
  ): Promise<UserSettingsRow> {
    const existing = await this.findOrCreateSettings(db, params.userId, params.actorId);
    const auditActorId = toAuditActorId(params.actorId);

    const updateInput: { [K in keyof typeof userSettings.$inferInsert]?: (typeof userSettings.$inferInsert)[K] | SQL } = {};

    if (params.patch.locale !== undefined) {
      updateInput.locale = params.patch.locale;
    }

    if (params.patch.timezone !== undefined) {
      updateInput.timezone = params.patch.timezone;
    }

    if (params.patch.reducedMotion !== undefined) {
      updateInput.reducedMotion = params.patch.reducedMotion;
    }

    if (params.patch.fontScale !== undefined) {
      updateInput.fontScale = params.patch.fontScale;
    }

    if (params.patch.sidebarCollapsed !== undefined) {
      updateInput.sidebarCollapsed = params.patch.sidebarCollapsed;
    }

    if (params.patch.seasonalDecor !== undefined) {
      updateInput.seasonalDecor = params.patch.seasonalDecor;
    }

    if (params.patch.notificationChannels !== undefined) {
      // Kinds not sent keep their stored choice.
      updateInput.notificationChannels = sql`coalesce(${userSettings.notificationChannels}, '{}'::jsonb) || ${JSON.stringify(params.patch.notificationChannels)}::jsonb`;
    }

    const [updated] = await db
      .update(userSettings)
      .set({
        ...updateInput,
        version: sql`${userSettings.version} + 1`,
        updatedAt: new Date(),
        updatedBy: auditActorId,
      })
      .where(
        and(
          eq(userSettings.id, existing.id),
          eq(userSettings.version, existing.version),
          isNull(userSettings.deletedAt),
        ),
      )
      .returning();

    if (updated) {
      return updated;
    }

    const fallback = await this.findSettingsByUserId(db, params.userId);

    if (!fallback) {
      throw new Error("Failed to update user settings");
    }

    return fallback;
  }

  /**
   * Loads the user with their settings; missing settings are created with defaults.
   */
  async findAggregate(
    db: AppDatabase,
    userId: string,
    actorId: string,
  ): Promise<UserAggregate | null> {
    const user = await this.findById(db, userId);

    if (!user) {
      return null;
    }

    const settings = await this.findOrCreateSettings(db, userId, actorId);

    return { user, settings };
  }
}

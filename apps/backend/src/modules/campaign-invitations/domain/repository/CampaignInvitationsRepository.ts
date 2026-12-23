import { notifyAccountActivity } from "#core/events/adminChanges";
import { and, eq, gt, isNull, lte, ne, or, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { campaignInvitations } from "#src/modules/campaign-invitations/domain/entities/CampaignInvitationsTable";

export type CampaignInvitationRow = typeof campaignInvitations.$inferSelect;

type CreateCampaignInvitationInput = {
  campaignId: string;
  email: string;
  targetUserId: string | null;
  role: CampaignInvitationRow["role"];
  tokenHash: string;
  expiresAt: Date;
  actorId: string;
  characterId: string | null;
};

/**
 * Pending invitations move to `ACCEPTED` (only while unexpired) or `REVOKED` (scoped to the campaign).
 */
type UpdateCampaignInvitationStatusInput =
  | { status: "ACCEPTED"; invitationId: string; actorId: string; now: Date }
  | { status: "REVOKED"; campaignId: string; invitationId: string; actorId: string; now: Date };

export class CampaignInvitationsRepository {
  /**
   * Deletes invitations closed before `cutoff`: accepted, revoked or declined, expired (also those
   * still `PENDING` past `expiresAt`) or deleted with their campaign's data. Returns how many.
   */
  async deleteClosedBefore(db: AppDatabase, cutoff: Date): Promise<number> {
    const deleted = await db
      .delete(campaignInvitations)
      .where(
        sql`case
          when ${campaignInvitations.deletedAt} is not null then ${campaignInvitations.deletedAt}
          when ${campaignInvitations.status} = 'ACCEPTED' then coalesce(${campaignInvitations.acceptedAt}, ${campaignInvitations.updatedAt})
          when ${campaignInvitations.status} = 'REVOKED' then coalesce(${campaignInvitations.revokedAt}, ${campaignInvitations.updatedAt})
          else ${campaignInvitations.expiresAt}
        end <= ${cutoff}`,
      )
      .returning({ id: campaignInvitations.id });

    return deleted.length;
  }

  async findByTokenHashForUpdate(
    db: AppDatabase,
    tokenHash: string,
  ): Promise<CampaignInvitationRow | null> {
    const [invitation] = await db
      .select()
      .from(campaignInvitations)
      .where(and(eq(campaignInvitations.tokenHash, tokenHash), isNull(campaignInvitations.deletedAt)))
      .for("update")
      .limit(1);

    return invitation ?? null;
  }

  /** The invitation of a token, unlocked (the public preview only reads it). */
  async findByTokenHash(db: AppDatabase, tokenHash: string): Promise<CampaignInvitationRow | null> {
    const [invitation] = await db
      .select()
      .from(campaignInvitations)
      .where(and(eq(campaignInvitations.tokenHash, tokenHash), isNull(campaignInvitations.deletedAt)))
      .limit(1);

    return invitation ?? null;
  }

  async findById(db: AppDatabase, invitationId: string): Promise<CampaignInvitationRow | null> {
    const [invitation] = await db
      .select()
      .from(campaignInvitations)
      .where(and(eq(campaignInvitations.id, invitationId), isNull(campaignInvitations.deletedAt)))
      .limit(1);

    return invitation ?? null;
  }

  async findByIdForUpdate(db: AppDatabase, invitationId: string): Promise<CampaignInvitationRow | null> {
    const [invitation] = await db
      .select()
      .from(campaignInvitations)
      .where(and(eq(campaignInvitations.id, invitationId), isNull(campaignInvitations.deletedAt)))
      .for("update")
      .limit(1);

    return invitation ?? null;
  }

  /**
   * The pending invitation of the same way: by user tag for the account, by email for the address
   * (only invitations by email). The two never meet, so a refused duplicate tells nothing about
   * which address belongs to which account.
   */
  async findPendingByCampaignTarget(
    db: AppDatabase,
    campaignId: string,
    target: { targetUserId: string } | { email: string },
  ): Promise<CampaignInvitationRow | null> {
    const [invitation] = await db
      .select()
      .from(campaignInvitations)
      .where(
        and(
          eq(campaignInvitations.campaignId, campaignId),
          "targetUserId" in target
            ? eq(campaignInvitations.targetUserId, target.targetUserId)
            : and(isNull(campaignInvitations.targetUserId), eq(campaignInvitations.email, target.email)),
          eq(campaignInvitations.status, "PENDING"),
          isNull(campaignInvitations.deletedAt),
        ),
      )
      .limit(1);

    return invitation ?? null;
  }

  /** The open invitation for a prepared character, if any (expired ones are marked before). */
  async findPendingByCharacter(db: AppDatabase, campaignId: string, characterId: string): Promise<CampaignInvitationRow | null> {
    const [invitation] = await db
      .select()
      .from(campaignInvitations)
      .where(
        and(
          eq(campaignInvitations.campaignId, campaignId),
          eq(campaignInvitations.characterId, characterId),
          eq(campaignInvitations.status, "PENDING"),
          isNull(campaignInvitations.deletedAt),
        ),
      )
      .limit(1);

    return invitation ?? null;
  }

  /**
   * Ends the other pending invitations of an account to a campaign once it joined: by user tag for
   * the account and by email for its address (`isAddressedTo`).
   */
  async revokeOtherPendingForAccount(
    db: AppDatabase,
    input: { campaignId: string; exceptInvitationId: string; userId: string; email: string; now: Date },
  ): Promise<void> {
    await db
      .update(campaignInvitations)
      .set({
        status: "REVOKED",
        revokedAt: input.now,
        version: sql`${campaignInvitations.version} + 1`,
        updatedAt: input.now,
        updatedBy: input.userId,
      })
      .where(
        and(
          eq(campaignInvitations.campaignId, input.campaignId),
          ne(campaignInvitations.id, input.exceptInvitationId),
          eq(campaignInvitations.status, "PENDING"),
          isNull(campaignInvitations.deletedAt),
          or(
            eq(campaignInvitations.targetUserId, input.userId),
            and(isNull(campaignInvitations.targetUserId), eq(campaignInvitations.email, input.email)),
          ),
        ),
      );
  }

  async create(
    db: AppDatabase,
    input: CreateCampaignInvitationInput,
  ): Promise<CampaignInvitationRow> {
    const [invitation] = await db
      .insert(campaignInvitations)
      .values({
        campaignId: input.campaignId,
        email: input.email,
        targetUserId: input.targetUserId,
        role: input.role,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        characterId: input.characterId,
        invitedBy: input.actorId,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      })
      .returning();
    await notifyAccountActivity(db, [input.actorId]);

    if (!invitation) {
      throw new Error("Failed to create campaign invitation");
    }

    return invitation;
  }

  async updateExpired(
    db: AppDatabase,
    now: Date,
    campaignId?: string,
  ): Promise<void> {
    const conditions = [
      eq(campaignInvitations.status, "PENDING"),
      lte(campaignInvitations.expiresAt, now),
      isNull(campaignInvitations.deletedAt),
    ];

    if (campaignId) {
      conditions.push(eq(campaignInvitations.campaignId, campaignId));
    }

    await db
      .update(campaignInvitations)
      .set({
        status: "EXPIRED",
        version: sql`${campaignInvitations.version} + 1`,
        updatedAt: now,
      })
      .where(and(...conditions));
  }

  async listPendingByCampaign(
    db: AppDatabase,
    campaignId: string,
    now: Date,
  ): Promise<CampaignInvitationRow[]> {
    return db
      .select()
      .from(campaignInvitations)
      .where(
        and(
          eq(campaignInvitations.campaignId, campaignId),
          eq(campaignInvitations.status, "PENDING"),
          gt(campaignInvitations.expiresAt, now),
          isNull(campaignInvitations.deletedAt),
        ),
      );
  }

  /** Campaigns with pending invitations the account sent (game masters invite to their own campaigns). */
  async listCampaignsWithPendingCreatedBy(db: AppDatabase, userId: string, now: Date): Promise<string[]> {
    const rows = await db
      .selectDistinct({ campaignId: campaignInvitations.campaignId })
      .from(campaignInvitations)
      .where(
        and(
          eq(campaignInvitations.createdBy, userId),
          eq(campaignInvitations.status, "PENDING"),
          gt(campaignInvitations.expiresAt, now),
          isNull(campaignInvitations.deletedAt),
        ),
      );

    return rows.map((row) => row.campaignId);
  }

  async listPendingForUser(
    db: AppDatabase,
    // email is null when the user's address is not verified: it must not reveal invitations.
    input: { userId: string; email: string | null; now: Date },
  ): Promise<CampaignInvitationRow[]> {
    // The rule of `CampaignInvitationsService.isAddressedTo`: by user tag the account, by email
    // address whoever has it (verified).
    const target =
      input.email === null
        ? eq(campaignInvitations.targetUserId, input.userId)
        : or(
            eq(campaignInvitations.targetUserId, input.userId),
            and(isNull(campaignInvitations.targetUserId), eq(campaignInvitations.email, input.email)),
          );

    return db
      .select()
      .from(campaignInvitations)
      .where(
        and(
          eq(campaignInvitations.status, "PENDING"),
          gt(campaignInvitations.expiresAt, input.now),
          isNull(campaignInvitations.deletedAt),
          target,
        ),
      );
  }

  async updateStatus(
    db: AppDatabase,
    input: UpdateCampaignInvitationStatusInput,
  ): Promise<CampaignInvitationRow | null> {
    const conditions = [
      eq(campaignInvitations.id, input.invitationId),
      eq(campaignInvitations.status, "PENDING"),
      isNull(campaignInvitations.deletedAt),
    ];
    const statusFields =
      input.status === "ACCEPTED"
        ? { acceptedBy: input.actorId, acceptedAt: input.now }
        : { revokedAt: input.now };

    if (input.status === "ACCEPTED") {
      conditions.push(gt(campaignInvitations.expiresAt, input.now));
    } else {
      conditions.push(eq(campaignInvitations.campaignId, input.campaignId));
    }

    const [updated] = await db
      .update(campaignInvitations)
      .set({
        status: input.status,
        ...statusFields,
        version: sql`${campaignInvitations.version} + 1`,
        updatedAt: input.now,
        updatedBy: input.actorId,
      })
      .where(and(...conditions))
      .returning();
    if (updated) await notifyAccountActivity(db, [input.actorId, updated.invitedBy]);

    return updated ?? null;
  }
}
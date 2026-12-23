import { and, asc, desc, eq, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";

import type { CampaignViewReadOnly } from "#core/campaign/campaignWrites";
import type { AppDatabase } from "#core/db/pool";
import { escapeLike } from "#core/db/escapeLike";
import type { CampaignRole } from "#core/http/requestContext";
import {
  campaigns,
  campaignMemberships,
  campaignSupportAccesses,
  keptCampaigns,
} from "#src/modules/campaigns/domain/entities/CampaignsTable";
import type { RequestCampaignDto } from "#src/modules/campaigns/domain/dto/RequestCampaignDto";
import { users } from "#src/modules/users/domain/entities/UsersTable";

export type CampaignRow = typeof campaigns.$inferSelect;
export type CampaignMembershipRow = typeof campaignMemberships.$inferSelect;

type CampaignListFilter = RequestCampaignDto["listQuery"];

/** Somebody the actor plays with, and where (`searchPeopleOfActor`). */
type SharedPerson = {
  userId: string;
  displayName: string;
  userTag: string;
  campaigns: Array<{ id: string; name: string; slug: string; role: CampaignRole }>;
};

/** Why a campaign fits a search: its name, or a member (display name or user tag). */
export type CampaignSearchMatch = {
  field: "name" | "member";
  member: { displayName: string; userTag: string; isOwner: boolean } | null;
};

export type CampaignAggregate = {
  campaign: CampaignRow;
  membership: CampaignMembershipRow | null;
  isOwner: boolean;
  /** The actor's role in the campaign; null for administrators without a membership. */
  role: CampaignRole | null;
  effectivePermissions: string[];
  /** Active members with an active account, the game master included; only lists count them. */
  memberCount?: number;
  /** The first members by name, the game master first; only lists name them. */
  members?: Array<{ userId: string; displayName: string; isOwner: boolean }>;
  /** Why nothing may change; set where it was looked up (reads), else derived from `archivedAt`. */
  readOnly?: CampaignViewReadOnly | null;
};

/** Members a campaign card shows by name; the rest are counted. */
const CARD_MEMBERS = 5;

export class CampaignsRepository {
  /** Campaigns made with a ruleset, archived ones too; its official workbench doesn't count. */
  async countByRuleset(db: AppDatabase, rulesetId: string): Promise<number> {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(campaigns)
      .where(and(eq(campaigns.rulesetId, rulesetId), eq(campaigns.kind, "CAMPAIGN"), isNull(campaigns.deletedAt)));

    return row?.count ?? 0;
  }

  /** The official workbenches (one per ruleset at most). */
  async listWorkbenches(db: AppDatabase): Promise<Array<{ id: string; rulesetId: string; slug: string; name: string }>> {
    return db
      .select({ id: campaigns.id, rulesetId: campaigns.rulesetId, slug: campaigns.slug, name: campaigns.name })
      .from(campaigns)
      .where(and(eq(campaigns.kind, "WORKBENCH"), isNull(campaigns.deletedAt)));
  }

  /** The official campaigns (`OFFICIAL`), archived ones too, newest change first. */
  async listOfficial(db: AppDatabase): Promise<CampaignRow[]> {
    return db
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.kind, "OFFICIAL"), isNull(campaigns.deletedAt)))
      .orderBy(desc(campaigns.updatedAt), desc(campaigns.id));
  }

  /** The account's library (`LIBRARY`), if it has one. */
  async findLibraryOf(db: AppDatabase, ownerUserId: string): Promise<CampaignRow | null> {
    const [row] = await db
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.ownerUserId, ownerUserId), eq(campaigns.kind, "LIBRARY"), isNull(campaigns.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async findMembershipCampaign(db: AppDatabase, campaignId: string) {
    const [campaign] = await db
      .select({
        id: campaigns.id,
        ownerUserId: campaigns.ownerUserId,
        rulesetId: campaigns.rulesetId,
        kind: campaigns.kind,
        name: campaigns.name,
        description: campaigns.description,
      })
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), isNull(campaigns.deletedAt)))
      .limit(1);

    return campaign ?? null;
  }

  async lockCampaign(db: AppDatabase, campaignId: string): Promise<void> {
    await db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), isNull(campaigns.deletedAt)))
      .for("update");
  }

  /** Ruleset of each campaign in one query; unknown and deleted campaigns are missing. */
  async listRulesetIds(db: AppDatabase, campaignIds: readonly string[]): Promise<Map<string, string>> {
    if (campaignIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: campaigns.id, rulesetId: campaigns.rulesetId })
      .from(campaigns)
      .where(and(inArray(campaigns.id, [...new Set(campaignIds)]), isNull(campaigns.deletedAt)));

    return new Map(rows.map((row) => [row.id, row.rulesetId]));
  }

  /**
   * The campaign, share-locked until the transaction ends: for writes of content that may only
   * happen while it isn't archived, so an archiving that runs at the same time waits for them.
   */
  async findByIdForShare(db: AppDatabase, campaignId: string): Promise<CampaignRow | null> {
    const rows = await db
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), isNull(campaigns.deletedAt)))
      .limit(1)
      .for("share");

    return rows[0] ?? null;
  }

  async findById(db: AppDatabase, campaignId: string): Promise<CampaignRow | null> {
    const rows = await db
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), isNull(campaigns.deletedAt)))
      .limit(1);

    return rows[0] ?? null;
  }

  async findMembership(
    db: AppDatabase,
    campaignId: string,
    userId: string,
  ): Promise<CampaignMembershipRow | null> {
    const rows = await db
      .select()
      .from(campaignMemberships)
      .where(
        and(
          eq(campaignMemberships.campaignId, campaignId),
          eq(campaignMemberships.userId, userId),
          eq(campaignMemberships.status, "ACTIVE"),
          isNull(campaignMemberships.deletedAt),
        ),
      )
      .limit(1);

    return rows[0] ?? null;
  }

  async listForActor(
    db: AppDatabase,
    actorId: string,
    filter: CampaignListFilter,
  ): Promise<CampaignAggregate[]> {
    const where = this.buildListWhere(filter);

    const memberCount = sql<number>`(
      select count(*)::int from ${campaignMemberships} as counted
      join ${users} as member on member.id = counted.user_id
      where counted.campaign_id = ${campaigns.id} and counted.status = 'ACTIVE' and counted.deleted_at is null
        and member.status = 'ACTIVE' and member.deleted_at is null
    )`;
    const members = sql<Array<{ userId: string; displayName: string; isOwner: boolean }>>`(
      select coalesce(json_agg(json_build_object('userId', shown.id, 'displayName', shown.display_name, 'isOwner', shown.is_owner)), '[]'::json)
      from (
        select member.id, member.display_name, member.id = ${campaigns.ownerUserId} as is_owner
        from ${campaignMemberships} as listed
        join ${users} as member on member.id = listed.user_id
        where listed.campaign_id = ${campaigns.id} and listed.status = 'ACTIVE' and listed.deleted_at is null
          and member.status = 'ACTIVE' and member.deleted_at is null
        order by member.id = ${campaigns.ownerUserId} desc, member.display_name
        limit ${CARD_MEMBERS}
      ) as shown
    )`;
    const rows = await db
      .select({
        campaign: campaigns,
        membership: campaignMemberships,
        memberCount,
        members,
      })
      .from(campaigns)
      .leftJoin(
        campaignMemberships,
        and(
          eq(campaignMemberships.campaignId, campaigns.id),
          eq(campaignMemberships.userId, actorId),
          eq(campaignMemberships.status, "ACTIVE"),
          isNull(campaignMemberships.deletedAt),
        ),
      )
      .where(
        and(
          ...where,
          or(eq(campaigns.ownerUserId, actorId), sql`${campaignMemberships.id} is not null`),
        ),
      )
      .orderBy(asc(campaigns.name), asc(campaigns.createdAt))
      .limit(filter.limit);

    return rows.map((row) => ({
      campaign: row.campaign,
      membership: row.membership,
      isOwner: row.campaign.ownerUserId === actorId,
      role: null,
      effectivePermissions: [],
      memberCount: Number(row.memberCount),
      members: row.members,
    }));
  }

  /** The campaigns (not libraries or workbenches, not archived) the actor leads or edits, by name. */
  async listLedBy(db: AppDatabase, actorId: string): Promise<Array<{ id: string; slug: string; name: string }>> {
    return db
      .select({ id: campaigns.id, slug: campaigns.slug, name: campaigns.name })
      .from(campaigns)
      .innerJoin(campaignMemberships, eq(campaignMemberships.campaignId, campaigns.id))
      .where(
        and(
          eq(campaignMemberships.userId, actorId),
          eq(campaignMemberships.role, "EDITOR"),
          eq(campaignMemberships.status, "ACTIVE"),
          isNull(campaignMemberships.deletedAt),
          eq(campaigns.kind, "CAMPAIGN"),
          isNull(campaigns.archivedAt),
          isNull(campaigns.deletedAt),
        ),
      )
      .orderBy(asc(campaigns.name));
  }

  /** The actor's active, unarchived campaigns (kind CAMPAIGN) with their role, by name. */
  async listMembershipsOf(
    db: AppDatabase,
    actorId: string,
  ): Promise<Array<{ id: string; slug: string; name: string; role: "EDITOR" | "PLAYER" }>> {
    return db
      .select({ id: campaigns.id, slug: campaigns.slug, name: campaigns.name, role: campaignMemberships.role })
      .from(campaigns)
      .innerJoin(campaignMemberships, eq(campaignMemberships.campaignId, campaigns.id))
      .where(
        and(
          eq(campaignMemberships.userId, actorId),
          eq(campaignMemberships.status, "ACTIVE"),
          isNull(campaignMemberships.deletedAt),
          eq(campaigns.kind, "CAMPAIGN"),
          isNull(campaigns.archivedAt),
          isNull(campaigns.deletedAt),
        ),
      )
      .orderBy(asc(campaigns.name));
  }

  async countForActor(
    db: AppDatabase,
    actorId: string,
    filter: CampaignListFilter,
  ): Promise<number> {
    const where = this.buildListWhere(filter);

    const [row] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(campaigns)
      .leftJoin(
        campaignMemberships,
        and(
          eq(campaignMemberships.campaignId, campaigns.id),
          eq(campaignMemberships.userId, actorId),
          eq(campaignMemberships.status, "ACTIVE"),
          isNull(campaignMemberships.deletedAt),
        ),
      )
      .where(
        and(
          ...where,
          or(eq(campaigns.ownerUserId, actorId), sql`${campaignMemberships.id} is not null`),
        ),
      );

    return row?.total ?? 0;
  }

  async createSupportAccess(db: AppDatabase, values: { campaignId: string; adminId: string; editing: boolean }): Promise<void> {
    await db.insert(campaignSupportAccesses).values(values);
  }

  async resolveCampaignAccess(input: {
    db: AppDatabase;
    campaignId: string;
    actorId: string | null;
  }): Promise<{
    campaignId: string;
    rulesetId: string;
    campaignMemberId: string | null;
    membershipActive: boolean;
    campaignRole: "OWNER" | "EDITOR" | "PLAYER" | null;
  } | null> {
    const campaign = await this.findById(input.db, input.campaignId);

    if (!campaign) {
      return null;
    }

    if (!input.actorId) {
      return {
        campaignId: campaign.id,
        rulesetId: campaign.rulesetId,
        campaignMemberId: null,
        membershipActive: false,
        campaignRole: null,
      };
    }

    const membership = await this.findMembership(input.db, campaign.id, input.actorId);
    const isOwner = campaign.ownerUserId === input.actorId;

    if (isOwner) {
      return {
        campaignId: campaign.id,
        rulesetId: campaign.rulesetId,
        campaignMemberId: membership?.id ?? null,
        membershipActive: true,
        campaignRole: "OWNER",
      };
    }

    if (!membership) {
      return {
        campaignId: campaign.id,
        rulesetId: campaign.rulesetId,
        campaignMemberId: null,
        membershipActive: false,
        campaignRole: null,
      };
    }

    return {
      campaignId: campaign.id,
      rulesetId: campaign.rulesetId,
      campaignMemberId: membership.id,
      membershipActive: true,
      campaignRole: membership.role,
    };
  }

  private buildListWhere(filter: CampaignListFilter) {
    const where = [isNull(campaigns.deletedAt), eq(campaigns.kind, "CAMPAIGN")];

    if (filter.status) {
      where.push(eq(campaigns.status, filter.status));
    }

    where.push(filter.archived ? isNotNull(campaigns.archivedAt) : isNull(campaigns.archivedAt));

    if (filter.search) {
      where.push(or(this.nameMatches(filter.search), this.memberMatches(filter.search)) as SQL);
    }

    return where;
  }

  /** Case- and accent-free "contains" for user input (`%` and `_` count as characters). */
  private contains(search: string): SQL {
    return sql`'%' || lower(immutable_unaccent(${escapeLike(search)})) || '%'`;
  }

  private nameMatches(search: string): SQL {
    return sql`lower(immutable_unaccent(${campaigns.name})) like ${this.contains(search)}`;
  }

  /**
   * An active member (the game master included) with an active account whose display name or user
   * tag fits; the same people the general search finds (`searchPeopleOfActor`).
   */
  private memberMatches(search: string): SQL {
    const pattern = this.contains(search);
    return sql`exists (
      select 1 from ${campaignMemberships} m
      join ${users} u on u.id = m.user_id and u.status = 'ACTIVE' and u.deleted_at is null
      where m.campaign_id = ${campaigns.id} and m.status = 'ACTIVE' and m.deleted_at is null
        and (lower(immutable_unaccent(u.display_name)) like ${pattern} or lower(u.user_tag) like ${pattern})
    )`;
  }

  /**
   * People the actor plays with (active members of the actor's campaigns that aren't archived,
   * active accounts, the actor left out) whose display name or user tag fits, each with the campaigns
   * they share with the actor and their role there. Nobody outside shared campaigns is found.
   */
  async searchPeopleOfActor(
    db: AppDatabase,
    actorId: string,
    search: string,
    limit: number,
  ): Promise<SharedPerson[]> {
    const pattern = this.contains(search);
    const rows = await db.execute<{
      user_id: string;
      display_name: string;
      user_tag: string;
      campaign_id: string;
      campaign_name: string;
      campaign_slug: string;
      role: "EDITOR" | "PLAYER";
      is_owner: boolean;
    }>(sql`
      select u.id as user_id, u.display_name, u.user_tag, c.id as campaign_id, c.name as campaign_name,
        c.slug as campaign_slug, theirs.role, c.owner_user_id = u.id as is_owner
      from ${campaignMemberships} mine
      join ${campaigns} c on c.id = mine.campaign_id and c.deleted_at is null and c.archived_at is null
      join ${campaignMemberships} theirs on theirs.campaign_id = c.id and theirs.status = 'ACTIVE' and theirs.deleted_at is null
      join ${users} u on u.id = theirs.user_id and u.status = 'ACTIVE' and u.deleted_at is null
      where mine.user_id = ${actorId} and mine.status = 'ACTIVE' and mine.deleted_at is null
        and u.id <> ${actorId}
        and (lower(immutable_unaccent(u.display_name)) like ${pattern} or lower(u.user_tag) like ${pattern})
      order by u.display_name, u.id, c.name
    `);

    const people = new Map<string, SharedPerson>();
    for (const row of rows.rows) {
      let person = people.get(row.user_id);
      if (!person) {
        if (people.size >= limit) continue;
        person = { userId: row.user_id, displayName: row.display_name, userTag: row.user_tag, campaigns: [] };
        people.set(row.user_id, person);
      }
      person.campaigns.push({
        id: row.campaign_id,
        name: row.campaign_name,
        slug: row.campaign_slug,
        role: row.is_owner ? "OWNER" : row.role,
      });
    }
    return [...people.values()];
  }

  /**
   * Why each listed campaign fits a search: its name, or else the first fitting member (the game
   * master first). Only the actor's own campaigns are asked, whose members the actor sees anyway.
   */
  async findSearchMatches(
    db: AppDatabase,
    campaignIds: readonly string[],
    search: string,
  ): Promise<Map<string, CampaignSearchMatch>> {
    if (campaignIds.length === 0) return new Map();
    const pattern = this.contains(search);
    const rows = await db
      .select({
        campaignId: campaigns.id,
        nameMatches: sql<boolean>`${this.nameMatches(search)}`,
        displayName: users.displayName,
        userTag: users.userTag,
        isOwner: sql<boolean>`${users.id} = ${campaigns.ownerUserId}`,
      })
      .from(campaigns)
      .leftJoin(
        campaignMemberships,
        and(
          eq(campaignMemberships.campaignId, campaigns.id),
          eq(campaignMemberships.status, "ACTIVE"),
          isNull(campaignMemberships.deletedAt),
        ),
      )
      .leftJoin(
        users,
        and(
          eq(users.id, campaignMemberships.userId),
          eq(users.status, "ACTIVE"),
          isNull(users.deletedAt),
          sql`(lower(immutable_unaccent(${users.displayName})) like ${pattern} or lower(${users.userTag}) like ${pattern})`,
        ),
      )
      .where(inArray(campaigns.id, [...campaignIds]))
      .orderBy(sql`${users.id} = ${campaigns.ownerUserId} desc nulls last`, asc(users.displayName));

    const matches = new Map<string, CampaignSearchMatch>();
    for (const row of rows) {
      if (matches.has(row.campaignId)) continue;
      if (row.nameMatches) matches.set(row.campaignId, { field: "name", member: null });
      else if (row.displayName && row.userTag)
        matches.set(row.campaignId, {
          field: "member",
          member: { displayName: row.displayName, userTag: row.userTag, isOwner: !!row.isOwner },
        });
    }
    return matches;
  }

  /**
   * Active (not archived) campaigns of an owner in the order they stay writable over the plan:
   * those the owner chose to keep first, then the oldest.
   */
  async listActiveOwnedRanked(
    db: AppDatabase,
    ownerUserIds: readonly string[],
  ): Promise<Array<{ id: string; ownerUserId: string; name: string; kept: boolean }>> {
    if (ownerUserIds.length === 0) {
      return [];
    }

    return db
      .select({
        id: campaigns.id,
        ownerUserId: campaigns.ownerUserId,
        name: campaigns.name,
        kept: sql<boolean>`${keptCampaigns.campaignId} is not null`,
      })
      .from(campaigns)
      .leftJoin(
        keptCampaigns,
        and(eq(keptCampaigns.campaignId, campaigns.id), eq(keptCampaigns.ownerUserId, campaigns.ownerUserId)),
      )
      .where(
        and(
          inArray(campaigns.ownerUserId, [...ownerUserIds]),
          eq(campaigns.kind, "CAMPAIGN"),
          isNull(campaigns.deletedAt),
          isNull(campaigns.archivedAt),
        ),
      )
      .orderBy(sql`${keptCampaigns.campaignId} is null`, asc(campaigns.createdAt), asc(campaigns.id));
  }

  /** Every campaign and the library an account owns, archived ones too (deleting the account). */
  async listAllOwned(db: AppDatabase, ownerUserId: string): Promise<Array<{ id: string; name: string }>> {
    return db
      .select({ id: campaigns.id, name: campaigns.name })
      .from(campaigns)
      .where(and(eq(campaigns.ownerUserId, ownerUserId), inArray(campaigns.kind, ["CAMPAIGN", "LIBRARY"])))
      .orderBy(asc(campaigns.createdAt));
  }

  async countActiveOwned(db: AppDatabase, ownerUserId: string): Promise<number> {
    const [row] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(campaigns)
      .where(
        and(
          eq(campaigns.ownerUserId, ownerUserId),
          eq(campaigns.kind, "CAMPAIGN"),
          isNull(campaigns.deletedAt),
          isNull(campaigns.archivedAt),
        ),
      );

    return row?.total ?? 0;
  }

  /** Replaces the owner's choice of campaigns that stay writable. */
  async updateKeptCampaigns(db: AppDatabase, ownerUserId: string, campaignIds: readonly string[]): Promise<void> {
    // A campaign handed over may still carry the former owner's choice.
    await db
      .delete(keptCampaigns)
      .where(
        campaignIds.length > 0
          ? or(eq(keptCampaigns.ownerUserId, ownerUserId), inArray(keptCampaigns.campaignId, [...campaignIds]))
          : eq(keptCampaigns.ownerUserId, ownerUserId),
      );

    if (campaignIds.length > 0) {
      await db.insert(keptCampaigns).values(campaignIds.map((campaignId) => ({ campaignId, ownerUserId })));
    }
  }
}

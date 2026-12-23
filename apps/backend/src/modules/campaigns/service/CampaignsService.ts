import type { CampaignKind } from "#src/modules/campaigns/domain/entities/CampaignsTable";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { campaignRoleOf } from "#core/content/viewer";
import { RFC_UUID_PATTERN } from "#core/uuid";
import {
  ConflictError,
  NotFoundError,
  UnauthenticatedError,
} from "#core/error/http/index";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { MessageLocale } from "#core/email/locale";
import type { CampaignContext, CampaignRole, RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { PermissionService } from "#core/permissions/service";
import {
  type CampaignAggregate,
  type CampaignMembershipRow,
  type CampaignRow,
  CampaignsRepository,
} from "#src/modules/campaigns/domain/repository/CampaignsRepository";
import {
  createTrackedCampaign,
  type TrackedCampaign,
} from "#src/modules/campaigns/history/TrackedCampaign";
import {
  createTrackedCampaignMembership,
  type TrackedCampaignMembership,
} from "#src/modules/campaigns/history/TrackedCampaignMembership";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";
import type { UsersModuleDependencies } from "#src/modules/users/index";

const uuidPattern = RFC_UUID_PATTERN;

type LoadedCampaign = {
  campaign: CampaignRow;
  membership: CampaignMembershipRow | null;
};

function toCampaignContext(context: RequestContext, campaign: CampaignRow): CampaignContext {
  return {
    actorId: context.actorId,
    systemRole: context.systemRole,
    campaignId: campaign.id,
    rulesetId: campaign.rulesetId,
    campaignMemberId: null,
    permissions: [],
  };
}

/**
 * The readable part of a campaign's address. Only the id in front of it counts, so it needs no
 * uniqueness: two campaigns may share it, and a name without Latin letters gets the fallback.
 */
function slugify(input: string): string {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
    .replace(/-+$/, "");

  return slug || "kampagne";
}

export class CampaignsService {
  public readonly trackedCampaign: TrackedCampaign;
  public readonly trackedMembership: TrackedCampaignMembership;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: CampaignsRepository,
    access: CampaignAccessPort,
    public readonly usersDependencies: UsersModuleDependencies,
    public readonly rulesetDependencies: RulesetModuleDependencies,
    public readonly permissionService?: PermissionService,
  ) {
    const historyRights = {
      resolveRole: async (campaignId: string, actorId: string, db: AppDatabase) =>
        campaignRoleOf(await access.findCampaignRole(campaignId, actorId, db)),
    };

    this.trackedCampaign = createTrackedCampaign(historyRights);
    this.trackedMembership = createTrackedCampaignMembership(historyRights);
  }

  async resolveCampaignAccess(input: {
    campaignId: string;
    actorId: string | null;
  }): Promise<{
    campaignId: string;
    rulesetId: string;
    campaignMemberId: string | null;
    membershipActive: boolean;
    campaignRole: "OWNER" | "EDITOR" | "PLAYER" | null;
  } | null> {
    return this.repository.resolveCampaignAccess({
      db: this.db,
      campaignId: input.campaignId,
      actorId: input.actorId,
    });
  }

  /** The official workbenches; `rulesetId` names the one of a ruleset. */
  async listWorkbenches(db: AppDatabase = this.db, rulesetId?: string) {
    const all = await this.repository.listWorkbenches(db);
    return rulesetId ? all.filter((workbench) => workbench.rulesetId === rulesetId) : all;
  }

  /** The official campaigns administrators keep for the marketplace. */
  listOfficial(db: AppDatabase = this.db) {
    return this.repository.listOfficial(db);
  }

  findMembershipCampaign(db: AppDatabase, campaignId: string) {
    return this.repository.findMembershipCampaign(db, campaignId);
  }

  /** The account's library, or null before it was set up. */
  /** The campaigns the actor leads or edits (not archived), by name: where they could take content. */
  async listLedBy(actorId: string, db: AppDatabase = this.db) {
    return this.repository.listLedBy(db, actorId);
  }

  /**
   * The actor's active, unarchived campaigns with their role (`EDITOR` covers the game master),
   * for overviews across campaigns (the dashboard).
   */
  async listMembershipsOf(actorId: string, db: AppDatabase = this.db) {
    return this.repository.listMembershipsOf(db, actorId);
  }

  async findLibraryOf(ownerUserId: string): Promise<{ id: string; slug: string; rulesetId: string } | null> {
    const library = await this.repository.findLibraryOf(this.db, ownerUserId);

    return library ? { id: library.id, slug: library.slug, rulesetId: library.rulesetId } : null;
  }

  /** Default ruleset of a new library: the newest active ruleset (by edition), else null. */
  async defaultLibraryRulesetId(): Promise<string | null> {
    const active = (await this.rulesetDependencies.service.listAll(this.db)).filter((ruleset) => ruleset.status === "ACTIVE");
    active.sort((a, b) => b.editionYear - a.editionYear || a.code.localeCompare(b.code));

    return active[0]?.id ?? null;
  }

  /** What an export names of its campaign (import-export). */
  async findExportedCampaign(
    db: AppDatabase,
    campaignId: string,
  ): Promise<{ name: string; description: string | null; rulesetId: string; kind: CampaignKind; official: boolean } | null> {
    const campaign = await this.repository.findById(db, campaignId);

    if (!campaign) return null;
    return {
      name: campaign.name,
      description: campaign.description,
      rulesetId: campaign.rulesetId,
      kind: campaign.kind,
      official: await this.isOfficialContainer(campaign),
    };
  }

  /**
   * Whether a container keeps official content, which every administrator maintains: a ruleset's
   * workbench, an official campaign or the official library (the system account's library).
   */
  async isOfficialContainer(campaign: { kind: CampaignKind; ownerUserId: string }): Promise<boolean> {
    if (campaign.kind === "WORKBENCH" || campaign.kind === "OFFICIAL") return true;
    return campaign.kind === "LIBRARY" && (await this.usersDependencies.service.isSystemAccount(campaign.ownerUserId));
  }

  /**
   * For the general search: the actor's own campaigns that aren't archived (by name or member,
   * with what matched) and the people it plays with in them.
   */
  async searchForActor(actorId: string, search: string, limits: { campaigns: number; people: number }) {
    // One after the other: a request holds one pool connection (see `AssetsService.accessFor`).
    const items = await this.repository.listForActor(this.db, actorId, { search, archived: false, limit: limits.campaigns });
    const people = await this.repository.searchPeopleOfActor(this.db, actorId, search, limits.people);
    const matches = await this.repository.findSearchMatches(
      this.db,
      items.map((item) => item.campaign.id),
      search,
    );

    return { items, people, matches };
  }

  lockCampaign(db: AppDatabase, campaignId: string): Promise<void> {
    return this.repository.lockCampaign(db, campaignId);
  }

  /** Every campaign and the library an account owns (deleting the account deletes them for good). */
  listAllOwned(ownerUserId: string): Promise<Array<{ id: string; name: string }>> {
    return this.repository.listAllOwned(this.db, ownerUserId);
  }

  /**
   * Resolves the authenticated actor through the users module, which uses its own connection.
   * Call this before opening a transaction. Looking through a player's eyes the one asking is
   * signed in, and the player looked as may be every player at once, who has no account.
   */
  async requireActorId(context: RequestContext): Promise<string> {
    if (!context.actorId) {
      throw new UnauthenticatedError("Authentication required");
    }

    if (!uuidPattern.test(context.actorId)) {
      throw new UnauthenticatedError("Valid actor identity required");
    }

    if (context.viewAs) return context.actorId;

    const actor = await this.usersDependencies.useCases.getOneUserBy.execute({
      userId: context.actorId,
    });

    if (!actor) {
      throw new UnauthenticatedError("Authenticated user not found");
    }

    return actor.id;
  }

  /**
   * Loads a campaign the actor may read: owner, active member or system admin.
   * Anyone else gets a 404 so the campaign stays hidden.
   */
  async loadReadableCampaign(
    context: RequestContext,
    actorId: string,
    campaignId: string,
  ): Promise<LoadedCampaign> {
    const loaded = await this.loadCampaign(actorId, campaignId);

    if (!loaded.membership && !this.isOwnerOrAdmin(context, actorId, loaded.campaign) && !viewedRoleOf(context, campaignId)) {
      throw new NotFoundError("Campaign not found");
    }

    return loaded;
  }

  /**
   * Loads a campaign the actor may change: owner or system admin.
   * Anyone else gets a 404 so the campaign stays hidden.
   */
  async loadManagedCampaign(
    context: RequestContext,
    actorId: string,
    campaignId: string,
  ): Promise<LoadedCampaign> {
    const loaded = await this.loadCampaign(actorId, campaignId);

    if (!this.isOwnerOrAdmin(context, actorId, loaded.campaign)) {
      throw new NotFoundError("Campaign not found");
    }

    return loaded;
  }

  /**
   * Rights check inside an action: owner or system admin, using the action's transaction.
   * Anyone else gets a 404 so the campaign stays hidden.
   */
  async assertCanManage(
    context: RequestContext,
    campaignId: string,
    db: AppDatabase,
  ): Promise<void> {
    const campaign = await this.repository.findById(db, campaignId);

    if (!campaign || !this.isOwnerOrAdmin(context, context.actorId as string, campaign)) {
      throw new NotFoundError("Campaign not found");
    }
  }

  async toAggregate(
    db: AppDatabase,
    context: RequestContext,
    campaign: CampaignRow,
  ): Promise<CampaignAggregate> {
    const membership = await this.repository.findMembership(
      db,
      campaign.id,
      context.actorId as string,
    );

    return this.buildAggregate(context, campaign, membership);
  }

  /** The language of a campaign's owner, which its content is shown and written in; null for the official containers. */
  async ownerLanguageOf(campaignId: string, db: AppDatabase = this.db): Promise<MessageLocale | null> {
    const campaign = await this.repository.findById(db, campaignId);

    if (campaign?.kind !== "CAMPAIGN" && campaign?.kind !== "LIBRARY") return null;
    const owner = await this.usersDependencies.service.recipientOf(campaign.ownerUserId, db);

    return owner?.audience.locale ?? null;
  }

  /** Owner, name and slug of a campaign, for messages to its game master (links, push texts); null when gone. */
  async messageFactsOf(
    campaignId: string,
    db: AppDatabase = this.db,
  ): Promise<{ ownerUserId: string; name: string; slug: string; archived: boolean } | null> {
    const campaign = await this.repository.findById(db, campaignId);

    return campaign
      ? { ownerUserId: campaign.ownerUserId, name: campaign.name, slug: campaign.slug, archived: campaign.archivedAt !== null }
      : null;
  }

  /**
   * For writes of a campaign's content inside a transaction (history guards): the campaign must exist
   * and not be archived; it stays share-locked, so archiving waits until the write committed.
   */
  async assertWritable(campaignId: string, db: AppDatabase): Promise<void> {
    const campaign = await this.repository.findByIdForShare(db, campaignId);

    if (!campaign) {
      throw new NotFoundError("Campaign not found");
    }

    this.assertNotArchived(campaign);
  }

  assertNotArchived(campaign: Pick<CampaignRow, "archivedAt">): void {
    if (campaign.archivedAt) {
      throw new ConflictError("Archived campaigns cannot be modified");
    }
  }

  buildAggregate(
    context: RequestContext,
    campaign: CampaignRow,
    membership: CampaignMembershipRow | null,
  ): CampaignAggregate {
    return this.attachEffectivePermissions(context, {
      campaign,
      membership,
      isOwner: false,
      role: null,
      effectivePermissions: [],
    });
  }

  attachEffectivePermissions(
    context: RequestContext,
    aggregate: CampaignAggregate,
  ): CampaignAggregate {
    const isOwner = aggregate.campaign.ownerUserId === context.actorId;
    // The membership is loaded active-only, so its role is the current one. Administrators listing
    // another user's campaigns get that user's memberships, which say nothing about their own role.
    const ownMembership = aggregate.membership?.userId === context.actorId ? aggregate.membership : null;
    const role = campaignRoleOf({ role: ownMembership?.role ?? null, isOwner }) ?? viewedRoleOf(context, aggregate.campaign.id);

    if (!this.permissionService) {
      return { ...aggregate, isOwner, role };
    }

    const campaignContext = toCampaignContext(context, aggregate.campaign);
    campaignContext.campaignMemberId = ownMembership?.id ?? null;
    // Without the role, keys bound to campaign roles would be listed for every member.
    campaignContext.campaignRole = role;

    const effectivePermissions = this.permissionService.listEffectivePermissions(campaignContext);

    return {
      ...aggregate,
      isOwner,
      role,
      effectivePermissions,
    };
  }

  slugify(input: string): string {
    return slugify(input);
  }

  private async loadCampaign(actorId: string, campaignId: string): Promise<LoadedCampaign> {
    const campaign = await this.repository.findById(this.db, campaignId);

    if (!campaign) {
      throw new NotFoundError("Campaign not found");
    }

    const membership = await this.repository.findMembership(this.db, campaignId, actorId);

    return { campaign, membership };
  }

  private isOwnerOrAdmin(
    context: RequestContext,
    actorId: string,
    campaign: CampaignRow,
  ): boolean {
    return campaign.ownerUserId === actorId || isSysAdminRole(context.systemRole);
  }
}

/** The role a request looks through (`#core/campaign/viewAs`), also for every player at once, who has no membership. */
function viewedRoleOf(context: RequestContext, campaignId: string): CampaignRole | null {
  return context.viewAs && context.campaign?.campaignId === campaignId ? context.campaign.campaignRole : null;
}

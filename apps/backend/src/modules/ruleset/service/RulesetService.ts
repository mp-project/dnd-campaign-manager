import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
} from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { RulesetEditionPort } from "#core/ruleset/rulesetEditions";
import {
  type RulesetAggregate,
  RulesetRepository,
} from "#src/modules/ruleset/domain/repository/RulesetRepository";

/** Counts what of a module still names a ruleset (campaigns, global content), deleted rows not. */
type RulesetUsage = {
  kind: "campaigns" | "content";
  count: (db: AppDatabase, rulesetId: string) => Promise<number>;
};

export class RulesetService implements RulesetEditionPort {
  private readonly usages: RulesetUsage[] = [];

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: RulesetRepository,
  ) {}

  /** Modules naming rulesets register what they count, so a ruleset in use is never deleted. */
  registerUsage(usage: RulesetUsage): void {
    this.usages.push(usage);
  }

  /**
   * The ruleset a new campaign is made with: it must exist and be active (archived rulesets are
   * offered to nobody, and a campaign's ruleset never changes). Share-locked until commit, so a
   * deletion waits and then sees the campaign.
   */
  async requireUsableForCampaign(db: AppDatabase, rulesetId: string): Promise<void> {
    const ruleset = await this.repository.lockById(db, rulesetId, "share");

    if (!ruleset) {
      throw new NotFoundError("Ruleset not found");
    }

    if (ruleset.status !== "ACTIVE") {
      throw new ConflictError("Ruleset is archived", { reason: "rulesetArchived" });
    }
  }

  /** What names the ruleset: campaigns (archived ones too) and global content. */
  async usageOf(db: AppDatabase, rulesetId: string): Promise<{ campaigns: number; content: number }> {
    const counts = { campaigns: 0, content: 0 };

    for (const usage of this.usages) {
      counts[usage.kind] += await usage.count(db, rulesetId);
    }
    return counts;
  }

  /**
   * Refuses to delete a ruleset that campaigns (archived ones too) or global content still name:
   * their sheets, exports and edition rules read it, and a deletion can't be undone.
   */
  async assertDeletable(db: AppDatabase, rulesetId: string): Promise<void> {
    if (!(await this.repository.lockById(db, rulesetId, "update"))) {
      throw new NotFoundError("Ruleset not found");
    }

    const counts = await this.usageOf(db, rulesetId);

    if (counts.campaigns > 0 || counts.content > 0) {
      throw new ConflictError("Ruleset is still in use", { reason: "rulesetInUse", ...counts });
    }
  }

  /**
   * Loads a ruleset with its progressions; also used by other modules to check that it exists.
   */
  async getById(context: RequestContext, rulesetId: string): Promise<RulesetAggregate> {
    this.assertAuthenticated(context);

    const ruleset = await this.repository.findAggregateById(this.db, rulesetId);

    if (!ruleset) {
      throw new NotFoundError("Ruleset not found");
    }

    return ruleset;
  }

  /** Every ruleset that isn't deleted, archived ones too (the official content's overview). */
  listAll(db: AppDatabase = this.db) {
    return this.repository.listAll(db);
  }

  /** Code, name and edition of rulesets (deleted ones are missing), for other modules' texts and scripts. */
  listSummaries(
    db: AppDatabase,
    by: { ids: readonly string[] } | { code: string },
  ): Promise<{ id: string; code: string; name: string; editionYear: number }[]> {
    return this.repository.listSummaries(db, by);
  }

  listEditionYears(rulesetIds: readonly string[], db: AppDatabase): Promise<Map<string, number>> {
    return this.repository.listEditionYears(db, rulesetIds);
  }

  /** Loads a ruleset with its progressions inside a transaction. */
  async loadAggregate(db: AppDatabase, rulesetId: string): Promise<RulesetAggregate> {
    const ruleset = await this.repository.findAggregateById(db, rulesetId);

    if (!ruleset) {
      throw new NotFoundError("Ruleset not found");
    }

    return ruleset;
  }

  async assertRulesetChangeRequiresMigration(input: {
    currentRulesetId: string;
    nextRulesetId: string;
  }): Promise<void> {
    if (input.currentRulesetId === input.nextRulesetId) {
      return;
    }

    throw new ConflictError("RULESET_CHANGE_REQUIRES_MIGRATION", {
      currentRulesetId: input.currentRulesetId,
      nextRulesetId: input.nextRulesetId,
    });
  }

  assertAuthenticated(context: RequestContext): string {
    if (!context.actorId) {
      throw new UnauthenticatedError("Authentication required");
    }

    return context.actorId;
  }

  /** Rulesets are written by administrators only (the admin website, through the kernel). */
  assertAdministrator(context: RequestContext): string {
    const actorId = this.assertAuthenticated(context);

    if (!isSysAdminRole(context.systemRole)) {
      throw new ForbiddenError("Only administrators may change rulesets");
    }

    return actorId;
  }
}

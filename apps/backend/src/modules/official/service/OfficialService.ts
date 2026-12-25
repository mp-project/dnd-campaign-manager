import type { AppDatabase } from "#core/db/pool";
import { ForbiddenError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import type { MarketplaceModuleDependencies } from "#src/modules/marketplace/index";
import type { OfficialCampaignDto, OfficialReleaseDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";
import type { UsersModuleDependencies } from "#src/modules/users/index";

/**
 * The official content of the rulesets: each ruleset's workbench (a campaign owned by the system
 * account that only administrators reach) and, built from it, the official versions.
 */
export class OfficialService {
  constructor(
    readonly db: AppDatabase,
    readonly campaigns: CampaignsModuleDependencies,
    readonly rulesets: RulesetModuleDependencies,
    readonly users: UsersModuleDependencies,
    readonly updates: ImportExportModuleDependencies["updates"],
    readonly marketplace: MarketplaceModuleDependencies,
  ) {}

  /** The official campaigns with their rulesets. */
  async officialCampaigns(): Promise<OfficialCampaignDto[]> {
    const rows = await this.campaigns.service.listOfficial(this.db);
    const rulesets = new Map(
      await Promise.all(
        [...new Set(rows.map((row) => row.rulesetId))].map(
          async (id) => [id, (await this.rulesets.service.loadAggregate(this.db, id)).ruleset] as const,
        ),
      ),
    );

    return rows.map((row) => {
      const ruleset = rulesets.get(row.rulesetId);

      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        ruleset: { id: row.rulesetId, name: ruleset?.name ?? "", editionYear: ruleset?.editionYear ?? 0 },
        archivedAt: row.archivedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  /** The routes ask for `official.manage`; the use cases refuse everybody else themselves too. */
  assertAdministrator(context: RequestContext): string {
    if (!context.actorId || !isSysAdminRole(context.systemRole)) {
      throw new ForbiddenError("Only administrators keep the official content");
    }
    return context.actorId;
  }

  /** Releases of a ruleset (all with null), newest first, with who released them. */
  async releases(rulesetId: string | null): Promise<OfficialReleaseDto[]> {
    const rows = await this.updates.listReleases(rulesetId);
    const names = new Map(
      (
        await this.users.service.listPublicSummaries([
          ...new Set(rows.flatMap((row) => (row.releasedBy ? [row.releasedBy] : []))),
        ])
      ).map((user) => [user.id, user.displayName]),
    );

    return rows.map((row) => ({
      id: row.id,
      rulesetId: row.rulesetId,
      label: row.label,
      note: row.note,
      status: row.status,
      failure: row.failure,
      counts: row.counts,
      sizeBytes: row.sizeBytes,
      releasedByName: row.releasedBy ? (names.get(row.releasedBy) ?? null) : null,
      createdAt: row.createdAt.toISOString(),
      readyAt: row.readyAt?.toISOString() ?? null,
    }));
  }

  /** The official library: the system account's library, null until set up. */
  async library() {
    return this.campaigns.service.findLibraryOf(await this.users.service.systemAccountId());
  }

  /** The label official packages of a campaign take: its ruleset's newest ready version for a workbench, else 1.0. */
  async packageLabelOf(campaignId: string): Promise<string> {
    const rulesetId = await this.campaigns.access.findRulesetId(campaignId, this.db);
    const workbench = rulesetId ? await this.workbenchOf(rulesetId) : null;

    if (!rulesetId || workbench?.id !== campaignId) return "1.0";
    return (await this.releases(rulesetId)).find((release) => release.status === "READY")?.label ?? "1.0";
  }

  workbenchOf(rulesetId: string, db: AppDatabase = this.db) {
    return this.campaigns.service.listWorkbenches(db, rulesetId).then((found) => found[0] ?? null);
  }
}

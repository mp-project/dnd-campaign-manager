import type { PublicService } from "#core/app/publicService";
import type { ContentReadPurpose } from "#core/content/access";
import { editRoutePrefix } from "#core/content/editRoutes";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { AssetRow } from "#src/modules/assets/domain/repository/AssetsRepository";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";
import type { ContentAccess } from "#src/modules/assets/service/ContentAccess";

/** The row of one kind of rule content: global (`campaignId` null) or custom content of a campaign. */
export type RuleContentRow = { id: string; assetId: string; campaignId: string | null; code: string };

/** The lookups every rule content repository answers. */
export type RuleContentRepository<Found> = {
  findById(db: AppDatabase, id: string): Promise<Found | null>;
  findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, Found>>;
};

/** For kinds whose global codes are unique per ruleset (custom ones are kept unique by an index). */
export type SystemCodeRepository<Found> = {
  /** Holds a lock on the code until the transaction ends, so two writes check one after the other. */
  lockSystemCode(db: AppDatabase, code: string): Promise<void>;
  /** Global content with the code, except the given row. */
  listSystemByCode(db: AppDatabase, input: { code: string; exceptId: string }): Promise<Found[]>;
};

export type RuleContentOptions<Found extends { asset: AssetRow }, Row extends RuleContentRow> = {
  /** Names the kind in messages: `"Class"` → "Class not found". */
  label: string;
  /** Path segment of its edit routes: `"classes"` → `/campaigns/:campaignId/classes/:id`. */
  routeSegment: string;
  /** The kind's own row in what the repository finds. */
  rowOf: (found: Found) => Row;
  repository: RuleContentRepository<Found>;
  assets: PublicService<AssetsService>;
};

export type WithRulesets<Found> = Found & { rulesetIds: readonly string[] };

/** Stands in for "no row to leave out" while content is being created. */
const NO_ROW_ID = "00000000-0000-0000-0000-000000000000";

/**
 * What the rule content modules (classes, subclasses, species, feats, features, backgrounds,
 * spells, items) do alike: finding their content globally, in a campaign or for a reader, adding
 * the rulesets and naming edit routes. A module's service holds one per kind of content and keeps
 * everything kind-specific itself.
 */
export class RuleContentRules<Found extends { asset: AssetRow }, Row extends RuleContentRow> {
  private readonly notFound: string;

  constructor(private readonly options: RuleContentOptions<Found, Row>) {
    this.notFound = `${options.label} not found`;
  }

  async require(db: AppDatabase, id: string): Promise<Found> {
    const found = await this.options.repository.findById(db, id);

    if (!found) {
      throw new NotFoundError(this.notFound);
    }

    return found;
  }

  /**
   * The content where the route says it is: of the campaign, or global for `campaignId` null.
   * Content elsewhere is a 404 as if it didn't exist.
   */
  async requireIn(db: AppDatabase, campaignId: string | null, id: string): Promise<Found> {
    const found = await this.require(db, id);

    if (this.options.rowOf(found).campaignId !== campaignId) {
      throw new NotFoundError(this.notFound);
    }

    return found;
  }

  /** The content if the access session lets its viewer read it for the purpose, else a 404. */
  async requireReadable(
    access: ContentAccess,
    id: string,
    purpose: ContentReadPurpose,
    db: AppDatabase,
  ): Promise<Found> {
    const found = await this.require(db, id);

    await access.require(purpose, found.asset, this.notFound, db);

    return found;
  }

  /** The content with the rulesets its asset is restricted to (empty for neutral content). */
  async loadRecords(db: AppDatabase, items: readonly Found[]): Promise<WithRulesets<Found>[]> {
    const rulesetIds = await this.options.assets.listRulesetIds(
      db,
      items.map(({ asset }) => asset.id),
    );

    return items.map((item) => ({ ...item, rulesetIds: rulesetIds.get(item.asset.id) ?? [] }));
  }

  async loadRecord(db: AppDatabase, found: Found): Promise<WithRulesets<Found>> {
    const [record] = await this.loadRecords(db, [found]);

    return record as WithRulesets<Found>;
  }

  /** Edit routes of the assets that are content of this kind in the campaign (or global for null). */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    const found = await this.options.repository.findByAssetIds(db, input.assetIds);
    const prefix = `${editRoutePrefix(input.campaignId)}/${this.options.routeSegment}`;

    return new Map(
      [...found]
        .map(([assetId, item]) => [assetId, this.options.rowOf(item)] as const)
        .filter(([, row]) => row.campaignId === input.campaignId)
        .map(([assetId, row]) => [assetId, `${prefix}/${row.id}`]),
    );
  }
}

/**
 * Global content needs a code no other non-archived global content of an overlapping ruleset uses
 * (neutral content overlaps with every ruleset). For the kinds with codes unique per ruleset:
 * classes, species, feats, backgrounds, spells and spell lists, items.
 */
export class UniqueSystemCodes<Found extends { asset: AssetRow }> {
  constructor(
    private readonly options: {
      /** Names the kind in the 409: `"Class"` → "Class code is already used …". */
      label: string;
      repository: SystemCodeRepository<Found>;
      assets: PublicService<AssetsService>;
    },
  ) {}

  /**
   * 409 naming the other asset when the code is taken; custom content (with a campaign) passes.
   * Takes the code lock first unless the caller already holds it (`lock: false`).
   */
  async assertFree(
    db: AppDatabase,
    row: { id: string | null; assetId: string; campaignId: string | null; code: string },
    options: { lock: boolean } = { lock: true },
  ): Promise<void> {
    if (row.campaignId !== null) {
      return;
    }

    const { repository, assets } = this.options;

    if (options.lock) {
      await repository.lockSystemCode(db, row.code);
    }

    const others = (await repository.listSystemByCode(db, { code: row.code, exceptId: row.id ?? NO_ROW_ID }))
      .map(({ asset }) => asset)
      .filter((asset) => asset.status !== "ARCHIVED" && asset.id !== row.assetId);

    if (others.length === 0) {
      return;
    }

    const own = await assets.ownRulesets(db, row.assetId);
    const otherRulesets = await assets.listRulesetIds(
      db,
      others.map((asset) => asset.id),
    );

    for (const asset of others) {
      const theirs = asset.rulesetPolicy === "NEUTRAL" ? null : (otherRulesets.get(asset.id) ?? []);
      const overlaps = own === null || theirs === null || own.some((rulesetId) => theirs.includes(rulesetId));

      if (overlaps) {
        throw new ConflictError(`${this.options.label} code is already used for one of these rulesets`, {
          code: row.code,
          assetId: asset.id,
        });
      }
    }
  }
}

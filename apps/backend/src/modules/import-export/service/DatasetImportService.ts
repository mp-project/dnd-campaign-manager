import { randomUUID } from "node:crypto";

import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  DATASET_LISTED_ENTRIES,
  type DatasetSummary,
  type ImportEntryAction,
  type ImportIssue,
  type ImportPreview,
  type ImportPreviewEntry,
  type ImportResultEntry,
} from "#src/modules/import-export/domain/CampaignImport";
import type { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import type { ContentUpdatesRepository } from "#src/modules/import-export/domain/repository/ContentUpdatesRepository";
import type { CampaignImportRunner, ImportJournal } from "#src/modules/import-export/imports/CampaignImportRunner";
import type { CampaignImports } from "#src/modules/import-export/imports/CampaignImports";
import { type ImportArchive, openLocalImportArchive } from "#src/modules/import-export/imports/ImportArchive";
import { originOf } from "#src/modules/import-export/service/ContentUpdatesService";
import { PACKAGE_CONTENT_FILES } from "#src/modules/import-export/service/PackageSnapshots";

type DatasetEntry = { file: string; name: string };

/**
 * Why an entry was left alone: its content was changed, archived or deleted here, or it came
 * without a note of when it was last in step (an import in the app, a run that was killed).
 */
type KeptReason = "CHANGED" | "ARCHIVED" | "DELETED" | "UNKNOWN";

/** What importing a dataset did with its entries (with `check`: what it would do). */
export type DatasetImportReport = {
  created: DatasetEntry[];
  /** Written again; `unchanged` were as the file says already (a check can't tell them apart). */
  updated: DatasetEntry[];
  unchanged: DatasetEntry[];
  kept: (DatasetEntry & { reason: KeptReason; fields: string[] })[];
  failed: (DatasetEntry & { error: string; issues: ImportIssue[] })[];
  /** Entries written with something missing (a reference, a picture). */
  notes: (DatasetEntry & { issues: ImportIssue[] })[];
  mediaFiles: number;
};

type DatasetImportInput = {
  context: RequestContext & { actorId: string };
  /** Where the content goes; null (only with `check`) while that place doesn't exist yet. */
  campaignId: string | null;
  /** Writes content changed or deleted here over too. */
  overwrite: boolean;
  /** Only says what would happen. */
  check: boolean;
  progress(done: number, total: number): void;
  /**
   * What an earlier run of the same import decided per entry, when that run was cut off: entries
   * it was to create and that are there now are written over, everything else keeps its action.
   */
  decided?: Readonly<Record<string, ImportEntryAction>> | undefined;
  /** Told what every entry will get before the first one is written, so a later run can go on with it. */
  onPlanned?(actions: Record<string, ImportEntryAction>): Promise<void>;
  /** What earlier runs of the same import wrote (an import in the app). */
  journal?: ImportJournal | undefined;
};

type Planned = { entry: ImportPreviewEntry; action: ImportEntryAction; kept: { reason: KeptReason; fields: string[] } | null };

/**
 * Imports a dataset again and again: entries are known by where they came from (`asset_origins`),
 * new ones created, existing ones written as the file says now. Content changed here since the
 * last run (any history entry after `synced_seq`) or deleted here stays and is reported, unless
 * `overwrite` is set; archived content always stays, it takes no changes until it is restored. Every entry goes through its module's use cases as the given account.
 */
export class DatasetImportService {
  constructor(
    private readonly db: AppDatabase,
    private readonly runner: CampaignImportRunner,
    private readonly repository: CampaignImportsRepository,
    private readonly updates: ContentUpdatesRepository,
    private readonly history: HistoryPort,
    private readonly imports: CampaignImports,
    private readonly libraryRulesets: (
      db: AppDatabase,
      campaignId: string,
      ruleset: NonNullable<ImportArchive["campaign"]>["ruleset"],
    ) => Promise<string[] | undefined>,
    private readonly isDataFile: (name: string) => boolean,
  ) {}

  /** A file on this machine (`content:import`): an export's ZIP or a JSON file. */
  async import(input: DatasetImportInput & { path: string }): Promise<DatasetImportReport> {
    const archive = await openLocalImportArchive(input.path, this.isDataFile);

    try {
      return await this.importArchive({ ...input, archive });
    } finally {
      await archive.close();
    }
  }

  /** An archive already open (an import uploaded in the app); the caller closes it. */
  async importArchive(input: DatasetImportInput & { archive: ImportArchive }): Promise<DatasetImportReport> {
    const { context, campaignId, archive } = input;

    if (campaignId) await this.imports.parts().content.assertCanWrite(context, campaignId, this.db);
    const preview = await this.runner.checkMixed({
      campaignId: campaignId ?? randomUUID(),
      archive,
      files: PACKAGE_CONTENT_FILES,
      dataset: true,
    });
    const plan = await this.plan(campaignId, archive, preview, input.overwrite, input.decided);

    if (input.check || !campaignId) return planned(plan);
    await input.onPlanned?.(Object.fromEntries(plan.map(({ entry, action }) => [entry.key, action])));

    return this.write({ ...input, campaignId }, archive, preview, plan);
  }

  private async write(
    input: DatasetImportInput & { campaignId: string },
    archive: ImportArchive,
    preview: ImportPreview,
    plan: readonly Planned[],
  ): Promise<DatasetImportReport> {
    const { context, campaignId } = input;
    const overwritten = plan.flatMap(({ entry, action }) => (action === "OVERWRITE" && entry.match ? [entry.match.assetId] : []));
    const before = await this.history.latestAssetSequences(this.db, overwritten);
    const newKeys = plan.flatMap(({ entry, action }) => (action === "CREATE" ? [entry.key] : []));

    await this.imports.parts().media.assertRoomFor({
      campaignId,
      viewer: context,
      totalBytes: this.runner.mediaToStore(preview, {
        strategy: "SKIP",
        actions: Object.fromEntries(plan.map(({ entry, action }) => [entry.key, action])),
      }).bytes,
    });
    try {
      const result = await this.runner.applyMixed({
        archive,
        preview,
        options: { strategy: "SKIP", actions: Object.fromEntries(plan.map(({ entry, action }) => [entry.key, action])) },
        writer: {
          context,
          campaignId,
          db: this.db,
          rulesetIds: await this.libraryRulesets(this.db, campaignId, archive.campaign?.ruleset ?? null),
        },
        progress: async (done, total) => input.progress(done, total),
        files: PACKAGE_CONTENT_FILES,
        dataset: true,
        journal: input.journal,
      });
      const after = await this.history.latestAssetSequences(this.db, overwritten);

      return {
        ...report(result.entries, (assetId) => before.get(assetId) !== after.get(assetId)),
        kept: keptOf(plan),
        mediaFiles: result.mediaFiles,
      };
    } finally {
      await this.markSynced(campaignId, archive, newKeys, overwritten);
    }
  }

  /** What was written is in step with the file now; later history entries are changes made here. */
  private async markSynced(campaignId: string, archive: ImportArchive, newKeys: readonly string[], overwritten: readonly string[]): Promise<void> {
    const origins = originsOf(archive);
    const created = await this.repository.findByOrigins(this.db, campaignId, newKeys.map((key) => origins.get(key) ?? key));
    const written = [...new Set([...overwritten, ...created.map((copy) => copy.assetId)])];
    const sequences = await this.history.latestAssetSequences(this.db, written);

    await this.updates.markSynced(this.db, new Map(written.map((assetId) => [assetId, sequences.get(assetId) ?? 0])));
  }

  private async plan(
    campaignId: string | null,
    archive: ImportArchive,
    preview: ImportPreview,
    overwrite: boolean,
    decided?: Readonly<Record<string, ImportEntryAction>>,
  ): Promise<Planned[]> {
    const origins = originsOf(archive);
    const matched = preview.entries.flatMap((entry) => (entry.match ? [entry.match.assetId] : []));
    const copies = new Map((await this.updates.findCopies(this.db, matched)).map((copy) => [copy.assetId, copy]));
    const synced = new Map([...copies.values()].flatMap((copy) => (copy.syncedSeq === null ? [] : [[copy.assetId, copy.syncedSeq] as const])));
    const latest = await this.history.latestAssetSequences(this.db, matched);
    const assets = await this.imports.parts().content.findMany(matched, this.db);
    const changed = await this.history.assetFieldsChangedAfter(this.db, synced);
    const newOrigins = preview.entries.flatMap((entry) => (entry.status === "NEW" ? [origins.get(entry.key) ?? entry.key] : []));
    const deleted = new Set(
      campaignId ? (await this.repository.findByOrigins(this.db, campaignId, newOrigins)).map((copy) => copy.originAssetId) : [],
    );

    return preview.entries.map((entry) =>
      continuedPlan(planEntry(entry, { origins, synced, latest, assets, changed, deleted, overwrite }), decided?.[entry.key]),
    );
  }
}

type PlanFacts = {
  origins: ReadonlyMap<string, string>;
  synced: ReadonlyMap<string, number>;
  latest: ReadonlyMap<string, number>;
  assets: ReadonlyMap<string, { status: string }>;
  changed: ReadonlyMap<string, readonly { entityType: string; field: string }[]>;
  deleted: ReadonlySet<string>;
  overwrite: boolean;
};

function planEntry(entry: ImportPreviewEntry, facts: PlanFacts): Planned {
  const { origins, synced, latest, assets, changed, deleted, overwrite } = facts;
  const assetId = entry.match?.assetId;
  const keep = (reason: KeptReason, fields: string[] = []): Planned => ({ entry, action: "SKIP", kept: { reason, fields } });

  if (!assetId) {
    return !overwrite && deleted.has(origins.get(entry.key) ?? entry.key) ? keep("DELETED") : { entry, action: "CREATE", kept: null };
  }
  if (assets.get(assetId)?.status === "ARCHIVED") return keep("ARCHIVED");
  const at = synced.get(assetId);

  if (!overwrite && at === undefined) return keep("UNKNOWN");
  if (!overwrite && (latest.get(assetId) ?? 0) > (at as number)) {
    return keep("CHANGED", (changed.get(assetId) ?? []).map(({ entityType, field }) => `${entityType}.${field}`));
  }

  return { entry, action: "OVERWRITE", kept: null };
}

/**
 * The plan of a run going on after one that was cut off: that run's decisions stand, and what it
 * was to create and created already is written over (it may lack its pictures or later names).
 */
function continuedPlan(fresh: Planned, decided: ImportEntryAction | undefined): Planned {
  if (!decided || decided === fresh.action) return fresh;
  if (decided === "SKIP") return { ...fresh, action: "SKIP", kept: fresh.kept ?? { reason: "UNKNOWN", fields: [] } };
  return { entry: fresh.entry, action: fresh.entry.match ? "OVERWRITE" : decided, kept: null };
}

/** A report as an import stores it: counts, and the entries needing a look up to a limit. */
export function datasetSummaryOf(report: DatasetImportReport): DatasetSummary {
  const listed = <T>(entries: readonly T[]) => ({ total: entries.length, entries: entries.slice(0, DATASET_LISTED_ENTRIES) });

  return {
    created: report.created.length,
    updated: report.updated.length,
    unchanged: report.unchanged.length,
    kept: listed(report.kept),
    overwritable: report.kept.filter((entry) => entry.reason !== "ARCHIVED").length,
    failed: listed(report.failed),
    notes: listed(report.notes),
    mediaFiles: report.mediaFiles,
  };
}

/** The origin of each entry that isn't its own key (a file built from an export). */
function originsOf(archive: ImportArchive): Map<string, string> {
  return new Map(
    [...archive.files].flatMap(([file, records]) =>
      PACKAGE_CONTENT_FILES.has(file)
        ? records.flatMap((record) => (typeof record.assetId === "string" ? [[record.assetId, originOf(record.assetId, record)] as const] : []))
        : [],
    ),
  );
}

function entryOf(entry: { file?: string | undefined; name: string }): DatasetEntry {
  return { file: entry.file ?? "", name: entry.name };
}

function keptOf(plan: readonly Planned[]): DatasetImportReport["kept"] {
  return plan.flatMap(({ entry, kept }) => (kept ? [{ ...entryOf(entry), ...kept }] : []));
}

function planned(plan: readonly Planned[]): DatasetImportReport {
  const valid = plan.filter(({ entry, kept }) => !entry.invalid && !kept);

  return {
    created: valid.flatMap(({ entry, action }) => (action === "CREATE" ? [entryOf(entry)] : [])),
    updated: valid.flatMap(({ entry, action }) => (action === "OVERWRITE" ? [entryOf(entry)] : [])),
    unchanged: [],
    kept: keptOf(plan),
    failed: plan.flatMap(({ entry }) => (entry.invalid ? [{ ...entryOf(entry), error: "INVALID", issues: entry.issues }] : [])),
    notes: valid.flatMap(({ entry }) => (entry.issues.length > 0 ? [{ ...entryOf(entry), issues: entry.issues }] : [])),
    mediaFiles: valid.reduce((sum, { entry, action }) => sum + (action === "CREATE" ? entry.mediaFiles : 0), 0),
  };
}

function report(
  entries: readonly ImportResultEntry[],
  hasChanged: (assetId: string) => boolean,
): Omit<DatasetImportReport, "kept" | "mediaFiles"> {
  const updated = entries.filter((entry) => entry.outcome === "UPDATED" && entry.assetId);
  const refused = (entry: ImportResultEntry) => entry.outcome === "FAILED" || (entry.outcome === "SKIPPED" && entry.issues.length > 0);

  return {
    created: entries.filter((entry) => entry.outcome === "CREATED").map(entryOf),
    updated: updated.filter((entry) => hasChanged(entry.assetId as string)).map(entryOf),
    unchanged: updated.filter((entry) => !hasChanged(entry.assetId as string)).map(entryOf),
    failed: entries.filter((entry) => refused(entry) || entry.error).map((entry) => ({
      ...entryOf(entry),
      error: entry.error ? [entry.error.code, entry.error.reason].filter(Boolean).join(" ") : "INVALID",
      issues: entry.issues,
    })),
    notes: entries
      .filter((entry) => !refused(entry) && !entry.error && entry.issues.length > 0)
      .map((entry) => ({ ...entryOf(entry), issues: entry.issues })),
  };
}

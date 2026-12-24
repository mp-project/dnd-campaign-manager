import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import type { Readable } from "node:stream";

import { ZodError } from "zod";

import { type ContentLanguage, ContentLanguageSchema } from "#core/content/language";
import { type ContentLicense, ContentLicenseSchema } from "#core/content/license";
import { type ContentTranslations, ContentTranslationsSchema } from "#core/content/translations";
import type { AppDatabase } from "#core/db/pool";
import { AppError } from "#core/error/AppError";
import { reportErrorInContext } from "#core/log/reportError";
import { replaceMentionsDeep } from "#core/text/mentions";
import { nameBasedUuid } from "#core/uuid";
import type {
  ImportEntryAction,
  ImportIssue,
  ImportOptions,
  ImportPreview,
  ImportPreviewEntry,
  ImportResult,
  ImportResultEntry,
} from "#src/modules/import-export/domain/CampaignImport";
import type { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import {
  type CampaignPartDefinition,
  type CampaignPartRefs,
  type CampaignImports,
  type ImportMediaAssignment,
  type ImportRecord,
  type ImportRefs,
  type ImportTypeDefinition,
  type ImportWriter,
  type SystemReference,
  textOf,
} from "#src/modules/import-export/imports/CampaignImports";
import type { ImportArchive } from "#src/modules/import-export/imports/ImportArchive";
import { ImportFileError, isExportId, referenceKey } from "#src/modules/import-export/imports/ImportArchive";
import type { CompleteImportedContentUseCase } from "#src/modules/import-export/useCase/CompleteImportedContentUseCase";

/** Keys of entries without an asset id of their own (hand-written files): the same on every run. */
const ENTRY_KEY_NAMESPACE = "3c7e2b1a-5d4f-4e8a-9b6c-1f2e3d4c5b6a";

/** Content of the file, found by its asset id. */
type Indexed = {
  file: string;
  record: ImportRecord;
  rowId: string | null;
  assetType: string | null;
  name: string | null;
  /** Where it came from first: its origin when it was imported before, else its own id. */
  originId: string;
};

type Entry = {
  key: string;
  record: ImportRecord;
  name: string;
  /** Ids of entries of the same file it names (to create those first). */
  names: Set<string>;
};

type Match = { assetId: string; name: string; assetType: string; by: "ORIGIN" | "NAME" | "ID" };

/** What an import found in its file, shared by the check and the writing. */
type Prepared = {
  definition: ImportTypeDefinition;
  entries: Entry[];
  index: Map<string, Indexed>;
  rows: Map<string, string>;
  /** Content of the campaign (or global) that ids of the file name, by those ids. */
  matches: Map<string, Match>;
  mediaFiles: Map<string, { path: string; mimeType: string; sizeBytes: number; record: ImportRecord }>;
  files: ReadonlyMap<string, ImportRecord[]>;
  /** Whether the ZIP holds media at all (an export without media brings none, without a word). */
  hasMedia: boolean;
  /** Shared (official) files of this app the file names: content refers to them, nothing is stored. */
  shared: ReadonlySet<string>;
  /** While a whole campaign is built: what other kinds are still to come and their rows so far. */
  run: CampaignRun | null;
};

/**
 * A whole campaign being built kind after kind: data files not written yet (content they name is
 * written later, so an entry naming it is written again at the end) and the rows written so far
 * (`<file>:<row id in the file>` → row id here), for references to rows of other files.
 */
/** A campaign being built: kinds still to come, rows and content built so far (by the export's ids). */
type CampaignRun = {
  pendingFiles: Set<string>;
  rows: Map<string, string>;
  built: Map<string, { assetId: string; rowId: string | null; assetType: string }>;
  /**
   * A dataset kept in step with its files: content is known by its origin alone (never by name, so
   * two languages may share names), content that is there already is named right away, and
   * overwriting brings its tags and pictures along too.
   */
  dataset?: boolean | undefined;
};

/**
 * The order in which a whole campaign is built: what content names comes before it where it can
 * (references to later kinds are written again at the end). Kinds not listed follow at the end.
 */
export const CAMPAIGN_ORDER = [
  "settings",
  "features",
  "spell-lists",
  "spells",
  "items",
  "classes",
  "subclasses",
  "species",
  "species-variants",
  "feats",
  "backgrounds",
  "sounds",
  "playlists",
  "locations",
  "npcs",
  "factions",
  "monsters",
  "quests",
  "encounters",
  "flags",
  "storylines",
  "storyline-sections",
  "notes",
  "characters",
  "character-states",
  "item-instances",
  "sessions",
  "reputation-accounts",
  "reputation-entries",
  "chronicle-entries",
  "game-table-visits",
  "game-table-arrivals",
  "asset-links",
  "location-positions",
  "location-markers",
  "storyline-section-positions",
] as const;

/** Outcomes that made new content of the entry. */
function createdBy(outcome: ImportResultEntry["outcome"]): boolean {
  return outcome === "CREATED" || outcome === "COPIED";
}

/** Outcomes that wrote the entry into the campaign. */
function writes(outcome: ImportResultEntry["outcome"]): boolean {
  return outcome === "CREATED" || outcome === "UPDATED" || outcome === "COPIED";
}

/** One step of building a whole campaign: a kind of content, or rows without content of their own. */
type CampaignStep = { file: string; records: number } & (
  | { definition: ImportTypeDefinition; part?: undefined }
  | { definition?: undefined; part: CampaignPartDefinition }
);

/**
 * Where an entry's content is (or will be) in the campaign: placed, `pending` (written later in
 * this run), or undefined (not brought along: then it is looked for like content outside the file).
 */
type Placement = (key: string) => { assetId: string; rowId: string | null } | "pending" | undefined;

type ImportProgress = (done: number, total: number) => Promise<void>;

/** An entry the write did already: where its content is, its result, and what is still to come. */
export type NotedEntry = {
  assetId: string | null;
  rowId: string | null;
  result: ImportResultEntry;
  /** False while the created entry's tags and pictures are still to come. */
  complete: boolean;
  /** Names content written later: written again at the end. */
  later: boolean;
};

/** How a part of a whole campaign went, noted once it is written. */
export type NotedPart = { written: number; skipped: number; failed: number };

/**
 * What the write of an import did so far, noted as it goes: a run following one that was cut off
 * reads it and goes on, so nothing is written twice. Without one (a check, a dataset run on the
 * machine) nothing is noted.
 */
export type ImportJournal = {
  entry(file: string, key: string): NotedEntry | undefined;
  /** Rows parts wrote, by `<file>:<row id in the file>` (the row here, null when none is named). */
  rows(): ReadonlyMap<string, string | null>;
  part(file: string): NotedPart | undefined;
  /** Media files stored, by the export's file id. */
  media(): ReadonlyMap<string, string>;
  noteEntry(file: string, key: string, entry: NotedEntry): Promise<void>;
  noteRewritten(file: string, key: string): Promise<void>;
  noteRow(file: string, rowId: string, targetId: string | null): Promise<void>;
  notePart(file: string, outcome: NotedPart): Promise<void>;
  noteMedia(exportId: string, storedId: string): Promise<void>;
};

/**
 * Reads an import file for one kind of content and either describes what it would do (`check`: a
 * preview per entry) or does it (`apply`). Entries are written through the module's use cases one
 * at a time, each its own action: a refused entry fails alone, with the module's error.
 */
export class CampaignImportRunner {
  constructor(
    private readonly db: AppDatabase,
    private readonly imports: CampaignImports,
    private readonly repository: CampaignImportsRepository,
    private readonly complete: CompleteImportedContentUseCase,
  ) {}

  private get assets() {
    return this.imports.parts().content;
  }

  private get media() {
    return this.imports.parts().media;
  }

  async check(params: { campaignId: string; contentType: string; archive: ImportArchive }): Promise<ImportPreview> {
    const prepared = await this.prepare(params.campaignId, params.contentType, params.archive);

    return this.checkEntries(prepared, params.archive);
  }

  /**
   * The check of every kind a file holds, for one import into an existing campaign: entries of
   * every kind count as brought along, so they may name each other across kinds.
   */
  async checkMixed(params: {
    campaignId: string;
    archive: ImportArchive;
    files?: ReadonlySet<string> | undefined;
    dataset?: boolean;
  }): Promise<ImportPreview> {
    const steps = this.mixedSteps(params.archive, params.files).filter((step) => step.definition);

    if (steps.length === 0) throw new ImportFileError("empty", "The file holds no content an import can bring");
    const run: CampaignRun = { ...this.everyEntryPlaced(params.archive, steps), dataset: params.dataset };
    const preview: ImportPreview = { entries: [], mediaFiles: 0, mediaBytes: 0 };

    for (const step of steps) {
      const prepared = await this.prepare(params.campaignId, step.file, params.archive, run);
      const checked = this.checkEntries(prepared, params.archive);

      preview.entries.push(...checked.entries.map((entry) => ({ ...entry, file: step.file })));
      preview.mediaFiles += checked.mediaFiles;
      preview.mediaBytes += checked.mediaBytes;
    }

    return preview;
  }

  /** Writes a checked import of several kinds as one run, kinds in the order a campaign is built. */
  async applyMixed(params: {
    archive: ImportArchive;
    preview: ImportPreview;
    options: ImportOptions;
    writer: ImportWriter;
    progress: ImportProgress;
    files?: ReadonlySet<string> | undefined;
    dataset?: boolean;
    journal?: ImportJournal | undefined;
  }): Promise<ImportResult> {
    const previewOf = new Map(params.preview.entries.map((entry) => [entry.key, entry]));
    const built = await this.build({
      archive: params.archive,
      writer: params.writer,
      steps: this.mixedSteps(params.archive, params.files),
      progress: params.progress,
      actionOf: (entry) => actionOf(previewOf.get(entry.key), params.options),
      previewOf: (entry) => previewOf.get(entry.key),
      storedMedia: new Map(params.journal?.media()),
      dataset: params.dataset,
      journal: params.journal,
    });

    return { entries: built.results, mediaFiles: built.mediaStored };
  }

  /**
   * The kinds of their own the file holds, in order: no kinds only a whole campaign brings and no
   * parts, unless `files` names them (a marketplace package's, with the links between its content).
   */
  private mixedSteps(archive: ImportArchive, files?: ReadonlySet<string>): CampaignStep[] {
    return this.campaignSteps(archive).filter((step) =>
      files ? files.has(step.file) : Boolean(step.definition && !step.definition.campaignOnly),
    );
  }

  /** A run in which every entry of these kinds is placed at its own key (for the check). */
  private everyEntryPlaced(archive: ImportArchive, steps: readonly CampaignStep[]): CampaignRun {
    const run: CampaignRun = { pendingFiles: new Set(), rows: new Map(), built: new Map() };

    for (const step of steps) {
      for (const record of archive.files.get(step.file) ?? []) {
        if (!isExportId(record.assetId)) continue;
        run.built.set(record.assetId, { assetId: record.assetId, rowId: record.assetId, assetType: step.definition?.assetType ?? "" });
        if (typeof record.id === "string") run.rows.set(`${step.file}:${record.id}`, record.assetId);
      }
    }

    return run;
  }

  private checkEntries(prepared: Prepared, archive: ImportArchive): ImportPreview {
    const keys = new Set(prepared.entries.map((entry) => entry.key));
    let mediaFiles = 0;
    let mediaBytes = 0;

    const entries = prepared.entries.map((entry): ImportPreviewEntry => {
      const issues: ImportIssue[] = [];
      // In the preview every entry counts as brought along, so names among them hold.
      const refs = this.refs(prepared, issues, (key) => (keys.has(key) ? { assetId: key, rowId: key } : undefined));
      const parsed = prepared.definition.schema.safeParse(prepared.definition.toCommand(entry.record, refs));

      if (!parsed.success) {
        for (const issue of parsed.error.issues) issues.push({ path: issue.path.join("."), code: "INVALID" });
      }

      const media = this.mediaOf(prepared, entry.record, archive, issues).flatMap((file) => (file.shared ? [] : [file]));
      const duplicate = prepared.matches.get(entry.key);

      mediaFiles += media.length;
      mediaBytes += media.reduce((sum, file) => sum + file.sizeBytes, 0);

      return {
        key: entry.key,
        name: entry.name,
        status: duplicate ? "DUPLICATE" : "NEW",
        match: duplicate ? { assetId: duplicate.assetId, name: duplicate.name, by: duplicate.by === "NAME" ? "NAME" : "ORIGIN" } : null,
        issues,
        invalid: issues.some((issue) => issue.code === "INVALID"),
        mediaFiles: media.length,
        mediaBytes: media.reduce((sum, file) => sum + file.sizeBytes, 0),
      };
    });

    return { entries, mediaFiles, mediaBytes };
  }

  /** The files the entries that will be created bring (for the space check before writing). */
  mediaToStore(preview: ImportPreview, options: ImportOptions): { files: number; bytes: number } {
    const chosen = preview.entries.filter((entry) => createsContent(actionOf(entry, options)));

    return {
      files: chosen.reduce((sum, entry) => sum + entry.mediaFiles, 0),
      bytes: chosen.reduce((sum, entry) => sum + entry.mediaBytes, 0),
    };
  }

  async apply(params: {
    campaignId: string;
    contentType: string;
    archive: ImportArchive;
    preview: ImportPreview;
    options: ImportOptions;
    writer: ImportWriter;
    progress: ImportProgress;
    journal?: ImportJournal | undefined;
  }): Promise<ImportResult> {
    const { archive, options, writer, journal } = params;
    const prepared = await this.prepare(params.campaignId, params.contentType, archive);
    const previewOf = new Map(params.preview.entries.map((entry) => [entry.key, entry]));
    const total = prepared.entries.length;
    let done = 0;
    let extra = 0;
    const written = await this.write(prepared, archive, writer, {
      actionOf: (entry) => actionOf(previewOf.get(entry.key), options),
      previewOf: (entry) => previewOf.get(entry.key),
      storedMedia: new Map(journal?.media()),
      journal,
      progress: async (deferred) => {
        done += 1;
        extra = deferred;
        await params.progress(done, total + extra);
      },
    });

    // Entries naming entries written after them: written again now that every name holds.
    for (const entry of written.later) {
      const result = written.results.get(entry.key) as ImportResultEntry;

      if (result.assetId) await this.rewrite(prepared, writer, entry, result, written.placement, written.matchRows);
      await journal?.noteRewritten(prepared.definition.file, entry.key);
      done += 1;
      await params.progress(done, total + written.later.length);
    }

    return {
      entries: prepared.entries.map((entry) => written.results.get(entry.key) as ImportResultEntry),
      mediaFiles: written.mediaStored,
    };
  }

  /**
   * What an export of a whole campaign holds: its campaign, the records of every kind an import
   * can write, and the media files. Nothing is matched: a new campaign has nothing yet.
   */
  checkCampaign(archive: ImportArchive): ImportPreview {
    const kinds = this.campaignSteps(archive);

    if (!kinds.some((kind) => kind.definition)) throw new ImportFileError("empty", "The file holds no content an import can bring");
    const media = this.campaignMedia(archive);

    return {
      entries: [],
      mediaFiles: media.length,
      mediaBytes: media.reduce((sum, file) => sum + file.sizeBytes, 0),
      campaign: {
        name: archive.campaign?.name ?? "",
        description: archive.campaign?.description ?? null,
        ruleset: archive.campaign?.ruleset ?? null,
        files: kinds.map((kind) => ({ file: kind.file, records: kind.records })),
      },
    };
  }

  /** Bytes of the media files a whole campaign brings (for the space check before it is built). */
  campaignMediaBytes(preview: ImportPreview): number {
    return preview.mediaBytes;
  }

  /**
   * Builds a whole campaign from an export, kind after kind in `CAMPAIGN_ORDER`, every entry
   * created through its module's use case. An entry naming content of a kind written later is
   * written again at the end, once everything is there (one its rules refuse without that content
   * waits and is created as soon as it is there); media files no content uses are stored
   * too. The result keeps only entries that failed or came with notes, and counts per kind.
   */
  async applyCampaign(params: {
    archive: ImportArchive;
    writer: ImportWriter;
    progress: ImportProgress;
    journal?: ImportJournal | undefined;
  }): Promise<ImportResult> {
    const storedMedia = new Map(params.journal?.media());
    const built = await this.build({
      archive: params.archive,
      writer: params.writer,
      steps: this.campaignSteps(params.archive),
      progress: params.progress,
      actionOf: () => "CREATE",
      previewOf: () => undefined,
      storedMedia,
      journal: params.journal,
    });
    const mediaStored = built.mediaStored + (await this.storeUnusedMedia(params.archive, params.writer, storedMedia, params.journal));

    return { entries: built.reported, files: built.files, mediaFiles: mediaStored };
  }

  /**
   * Writes the kinds (and parts) of a file in their order, each entry through its module, as one
   * run: references between the kinds hold (`CampaignRun`), an entry naming a kind written later is
   * written again at the end, and one its rules refuse without that content waits until it is there.
   */
  private async build(params: {
    archive: ImportArchive;
    writer: ImportWriter;
    steps: CampaignStep[];
    progress: ImportProgress;
    actionOf(entry: Entry): ImportEntryAction;
    previewOf(entry: Entry): ImportPreviewEntry | undefined;
    storedMedia: Map<string, string>;
    dataset?: boolean | undefined;
    journal?: ImportJournal | undefined;
  }) {
    const { archive, writer, steps, storedMedia, journal } = params;
    const run: CampaignRun = {
      pendingFiles: new Set(steps.map((step) => step.file)),
      rows: new Map([...(journal?.rows() ?? [])].flatMap(([key, rowId]) => (rowId ? [[key, rowId] as const] : []))),
      built: new Map(),
      dataset: params.dataset,
    };
    /** The part being written, whose records `written` notes. */
    let partFile = "";
    /** Asset ids of the export → assets built here (or the campaign's copy of global content it names). */
    const assets = await this.copiesOf(writer.db, writer.campaignId, archive.systemReferences);
    /** Asset ids of the export this run created content for (not matched, skipped or overwritten). */
    const created = new Set<string>();
    const reported: ImportResultEntry[] = [];
    const all: ImportResultEntry[] = [];
    const files: NonNullable<ImportResult["files"]> = [];
    const later: { file: string; entry: Entry; result: ImportResultEntry }[] = [];
    const total = steps.reduce((sum, step) => sum + step.records, 0);
    let done = 0;
    let deferred = 0;
    let mediaStored = 0;

    const partRefs: CampaignPartRefs = {
      asset: (assetId) => (typeof assetId === "string" ? (assets.get(referenceKey(assetId)) ?? null) : null),
      row: (file, rowId) => (typeof rowId === "string" ? (run.rows.get(`${file}:${rowId}`) ?? null) : null),
      record: (file, rowId) => (archive.files.get(file) ?? []).find((record) => record.id === rowId),
      remember: async (file, rowId, newRowId) => {
        if (typeof rowId !== "string") return;
        run.rows.set(`${file}:${rowId}`, newRowId);
        await journal?.noteRow(file, rowId, newRowId);
      },
      written: async (rowId) => {
        if (typeof rowId === "string") await journal?.noteRow(partFile, rowId, null);
      },
      nameOf: (assetId) => {
        if (typeof assetId !== "string") return null;
        for (const step of steps) {
          const record = (archive.files.get(step.file) ?? []).find((candidate) => candidate.assetId === referenceKey(assetId));
          const title = (record?.asset as { title?: unknown } | undefined)?.title;

          if (typeof title === "string") return title;
        }

        return null;
      },
      created: (assetId) => typeof assetId === "string" && created.has(referenceKey(assetId)),
    };

    /** Entries refused for want of content of a kind written later, with their result and file summary. */
    const waiting: { file: string; entry: Entry; result: ImportResultEntry; summary: NonNullable<ImportResult["files"]>[number] }[] = [];
    /** Creates the waiting entries whose content is there now; at the end, every one (or it fails). */
    const createWaiting = async (final: boolean) => {
      for (const file of new Set(waiting.map((item) => item.file))) {
        const items = waiting.filter((item) => item.file === file);
        const keys = new Set(items.map((item) => item.entry.key));
        const base = await this.prepare(writer.campaignId, file, archive, run);
        const prepared = { ...base, entries: base.entries.filter((entry) => keys.has(entry.key)) };
        const written = await this.write(prepared, archive, writer, {
          actionOf: params.actionOf,
          previewOf: params.previewOf,
          storedMedia,
          journal,
          progress: async () => {},
          mayWait: !final,
        });
        const stillWaiting = new Set(written.waiting.map((entry) => entry.key));

        mediaStored += written.mediaStored;
        for (const item of items) {
          if (stillWaiting.has(item.entry.key)) continue;
          waiting.splice(waiting.indexOf(item), 1);
          Object.assign(item.result, written.results.get(item.entry.key), { file });
          if (createdBy(item.result.outcome)) created.add(item.entry.key);
          const place = written.placement(item.entry.key);

          if (place && place !== "pending") {
            assets.set(item.entry.key, place.assetId);
            run.built.set(item.entry.key, { ...place, assetType: prepared.definition.assetType });
            if (typeof item.entry.record.id === "string" && place.rowId) run.rows.set(`${file}:${item.entry.record.id}`, place.rowId);
          }
          item.summary.skipped -= 1;
          if (item.result.outcome === "FAILED") {
            item.summary.failed += 1;
            reported.push(item.result);
          } else if (writes(item.result.outcome)) item.summary.written += 1;
          else item.summary.skipped += 1;
        }
        for (const entry of written.later) later.push({ file, entry, result: written.results.get(entry.key) as ImportResultEntry });
      }
    };

    for (const step of steps) {
      await createWaiting(false);
      if (step.part) {
        const all = archive.files.get(step.file) ?? [];
        const noted = journal?.part(step.file);

        if (noted) {
          run.pendingFiles.delete(step.file);
          files.push({ file: step.file, ...noted });
          done += all.length;
          await params.progress(done, total + deferred);
          continue;
        }
        const rows = journal?.rows();
        const records = all.filter((record) => typeof record.id !== "string" || !rows?.has(`${step.file}:${record.id}`));
        const before = all.length - records.length;
        let outcome: Awaited<ReturnType<CampaignPartDefinition["write"]>> = { written: 0, failed: records.length };

        partFile = step.file;
        try {
          outcome = await step.part.write(writer, records, partRefs);
        } catch (error) {
          // The rows of this part are missing; the campaign stands without them.
          reportErrorInContext(error, "Writing a part of a campaign import failed", {
            task: "import-export.import",
            campaignId: writer.campaignId,
          });
        }
        for (const [index, { name, error }] of (outcome.refused ?? []).entries()) {
          reported.push({
            key: nameBasedUuid(`${step.file}:refused:${index}`, ENTRY_KEY_NAMESPACE),
            file: step.file,
            name,
            outcome: "FAILED",
            assetId: null,
            error: errorOf(error, writer.campaignId),
            issues: refusedFields(error),
          });
        }
        run.pendingFiles.delete(step.file);
        const summary = { written: before + outcome.written, skipped: records.length - outcome.written - outcome.failed, failed: outcome.failed };

        await journal?.notePart(step.file, summary);
        files.push({ file: step.file, ...summary });
        done += all.length;
        await params.progress(done, total + deferred);
        continue;
      }

      const prepared = await this.prepare(writer.campaignId, step.file, archive, run);
      const written = await this.write(prepared, archive, writer, {
        actionOf: params.actionOf,
        previewOf: params.previewOf,
        storedMedia,
        journal,
        mayWait: true,
        progress: async (laterCount) => {
          done += 1;
          await params.progress(done, total + deferred + laterCount);
        },
      });
      const results = [...written.results.values()];

      run.pendingFiles.delete(step.file);
      deferred += written.later.length;
      mediaStored += written.mediaStored;
      for (const entry of prepared.entries) {
        const result = written.results.get(entry.key) as ImportResultEntry;
        const place = written.placement(entry.key);

        if (place && place !== "pending") {
          assets.set(entry.key, place.assetId);
          run.built.set(entry.key, { ...place, assetType: prepared.definition.assetType });
          if (typeof entry.record.id === "string" && place.rowId) run.rows.set(`${step.file}:${entry.record.id}`, place.rowId);
        }
        result.file = step.file;
        if (createdBy(result.outcome)) created.add(entry.key);
        all.push(result);
      }
      for (const entry of written.later) later.push({ file: step.file, entry, result: written.results.get(entry.key) as ImportResultEntry });
      const summary = {
        file: step.file,
        written: results.filter((result) => writes(result.outcome)).length,
        skipped: results.filter((result) => result.outcome === "SKIPPED").length - written.waiting.length,
        failed: results.filter((result) => result.outcome === "FAILED").length,
      };

      files.push(summary);
      // Waiting entries count once they are written (or fail); until then they are neither.
      summary.skipped += written.waiting.length;
      for (const entry of written.waiting) waiting.push({ file: step.file, entry, result: written.results.get(entry.key) as ImportResultEntry, summary });
      reported.push(...results.filter((result) => result.outcome === "FAILED"));
    }

    await createWaiting(true);
    // Everything is there now: entries that named later kinds get those names.
    for (const file of new Set(later.map((item) => item.file))) {
      const prepared = await this.prepare(writer.campaignId, file, archive, run);
      const matchRows = await this.matchRowsOf(prepared);

      for (const item of later.filter((candidate) => candidate.file === file)) {
        if (item.result.assetId) await this.rewrite(prepared, writer, item.entry, item.result, () => undefined, matchRows);
        await journal?.noteRewritten(file, item.entry.key);
        done += 1;
        await params.progress(done, total + deferred);
      }
    }
    reported.push(...all.filter((result) => result.outcome !== "FAILED" && (result.issues.length > 0 || result.error)));

    return { reported, results: all, files, mediaStored };
  }


  /** The kinds and parts the archive holds records of, in the order a campaign is built. */
  private campaignSteps(archive: ImportArchive): CampaignStep[] {
    const rank = (file: string) => {
      const index = (CAMPAIGN_ORDER as readonly string[]).indexOf(file);

      return index === -1 ? CAMPAIGN_ORDER.length : index;
    };
    const steps: CampaignStep[] = [
      ...this.imports.types().map((definition) => ({ file: definition.file, definition, records: archive.files.get(definition.file)?.length ?? 0 })),
      ...this.imports.campaignParts().map((part) => ({ file: part.file, part, records: archive.files.get(part.file)?.length ?? 0 })),
    ];

    return steps.filter((step) => step.records > 0).sort((first, second) => rank(first.file) - rank(second.file));
  }

  /** Files the archive names as shared (official) that this app holds. */
  private async sharedMediaOf(archive: ImportArchive): Promise<Set<string>> {
    const ids = (archive.files.get("media-files") ?? []).flatMap((record) =>
      record.scope === "SYSTEM" && typeof record.id === "string" ? [record.id] : [],
    );

    return ids.length > 0 ? this.media.sharedAmong(ids) : new Set();
  }

  /** The media files the archive holds (described in `media-files` and present in the ZIP). */
  private campaignMedia(archive: ImportArchive) {
    return (archive.files.get("media-files") ?? []).flatMap((record) => {
      const content = typeof record.id === "string" && typeof record.file === "string" && typeof record.mimeType === "string" ? archive.media(record.file) : null;

      return content ? [{ record, id: record.id as string, mimeType: record.mimeType as string, ...content }] : [];
    });
  }

  /** Media files of the export no content uses (a music library): stored as files of the campaign. */
  private async storeUnusedMedia(
    archive: ImportArchive,
    writer: ImportWriter,
    stored: Map<string, string>,
    journal: ImportJournal | undefined,
  ): Promise<number> {
    let count = 0;
    const shared = await this.sharedMediaOf(archive);

    for (const file of this.campaignMedia(archive)) {
      if (stored.has(file.id) || shared.has(file.id)) continue;
      try {
        const mediaId = await this.media.store({ campaignId: writer.campaignId, viewer: writer.context, file: mediaFileOf(file.record, file) });

        stored.set(file.id, mediaId);
        await journal?.noteMedia(file.id, mediaId);
        count += 1;
      } catch (error) {
        // A file that can't be stored is missing in the library; the campaign stands without it.
        reportErrorInContext(error, "Storing an unused media file of an import failed", {
          task: "import-export.import",
          campaignId: writer.campaignId,
        });
      }
    }

    return count;
  }

  /** Rows of content the prepared kind matched (references to rows of the same kind). */
  private async matchRowsOf(prepared: Prepared): Promise<Map<string, string>> {
    const { definition } = prepared;

    return definition.rowIdsOf
      ? definition.rowIdsOf(
          this.db,
          [...prepared.matches.values()].filter((match) => match.assetType === definition.assetType).map((match) => match.assetId),
        )
      : new Map<string, string>();
  }

  /** Writes an entry again with every name it holds now (after the entries it named were written). */
  private async rewrite(
    prepared: Prepared,
    writer: ImportWriter,
    entry: Entry,
    result: ImportResultEntry,
    placement: Placement,
    matchRows: ReadonlyMap<string, string>,
  ): Promise<void> {
    try {
      const issues: ImportIssue[] = [];
      const refs = this.refs(prepared, issues, placement, matchRows);
      const assetId = result.assetId as string;
      const record = refs.withMentions(entry.record);
      const { translations } = statedOf(record, this.refs(prepared, [], placement, matchRows));

      await prepared.definition.update(writer, assetId, prepared.definition.schema.parse(prepared.definition.toCommand(record, refs)));
      if (translations) {
        await this.complete.execute(writer.context, { campaignId: writer.campaignId, assetId, tagNames: [], translations, media: [] });
      }
      result.issues = mergeIssues(
        result.issues.filter((issue) => issue.code !== "REFERENCE_MISSING"),
        issues,
      );
    } catch (error) {
      result.error = errorOf(error, writer.campaignId);
    }
  }

  /**
   * Writes the prepared entries in reference order, each through the module's use case as its own
   * action; answers how each went, where each one is now, and the entries to write again.
   */
  private async write(
    prepared: Prepared,
    archive: ImportArchive,
    writer: ImportWriter,
    how: {
      actionOf(entry: Entry): ImportEntryAction;
      previewOf(entry: Entry): ImportPreviewEntry | undefined;
      storedMedia: Map<string, string>;
      progress(deferred: number): Promise<void>;
      /** Building a whole campaign: an entry refused for want of later content waits for the end. */
      mayWait?: boolean;
      journal?: ImportJournal | undefined;
    },
  ) {
    const { definition } = prepared;
    const { journal } = how;
    const file = definition.file;
    /** Where each entry's content is in the campaign once it was written or matched. */
    const placed = new Map<string, { assetId: string; rowId: string | null }>();
    const pending = new Set<string>();
    const actions = new Map<string, ImportEntryAction>();

    for (const entry of prepared.entries) {
      const action = how.actionOf(entry);
      const match = prepared.matches.get(entry.key);
      const noted = journal?.entry(file, entry.key);

      actions.set(entry.key, action);
      if (noted?.assetId) {
        placed.set(entry.key, { assetId: noted.assetId, rowId: noted.rowId });
      } else if ((action === "SKIP" || action === "OVERWRITE") && match) {
        placed.set(entry.key, { assetId: match.assetId, rowId: null });
      } else if (createsContent(action)) {
        pending.add(entry.key);
      }
    }
    // Rows of content already in the campaign, for references to rows (a place's parent).
    const matchRows = await this.matchRowsOf(prepared);

    for (const place of placed.values()) place.rowId = matchRows.get(place.assetId) ?? place.rowId;

    const results = new Map<string, ImportResultEntry>();
    const later: Entry[] = [];
    const waiting: Entry[] = [];
    let mediaStored = 0;

    const placement: Placement = (key) => placed.get(key) ?? (pending.has(key) ? "pending" : undefined);

    for (const entry of ordered(prepared.entries)) {
      const noted = journal?.entry(file, entry.key);

      if (noted) {
        const result: ImportResultEntry = { ...noted.result, issues: [...noted.result.issues] };

        results.set(entry.key, result);
        if (!noted.complete && noted.assetId) {
          // Created by a run that was cut off before its tags and pictures: they come now.
          const refs = this.refs(prepared, [], placement, matchRows);
          const stated = statedOf(refs.withMentions(entry.record), refs);

          try {
            mediaStored += await this.completeEntry(prepared, archive, writer, entry, stated, noted.assetId, how.storedMedia, result.issues, journal, true);
          } catch (error) {
            result.error = errorOf(error, writer.campaignId);
            result.issues.push({ path: "media", code: "MEDIA_MISSING" });
          }
          await journal?.noteEntry(file, entry.key, { ...noted, result, complete: true });
        }
        if (noted.later) later.push(entry);
        await how.progress(later.length);
        continue;
      }
      const action = actions.get(entry.key) as ImportEntryAction;
      const preview = how.previewOf(entry);
      const match = prepared.matches.get(entry.key);
      const issues: ImportIssue[] = [];
      const result: ImportResultEntry = { key: entry.key, name: entry.name, outcome: "SKIPPED", assetId: match?.assetId ?? null, error: null, issues };

      results.set(entry.key, result);
      try {
        if (action === "SKIP" || preview?.invalid || (action === "OVERWRITE" && !match)) {
          if (preview?.invalid) result.issues.push(...preview.issues);
        } else {
          let deferred = false;
          const refs = this.refs(prepared, issues, placement, matchRows, () => {
            deferred = true;
          });
          const record = refs.withMentions(entry.record);
          const parsed = definition.schema.safeParse(definition.toCommand(record, refs));

          if (!parsed.success && deferred && how.mayWait) {
            // Refused only for want of content written later (a required list entry): created at the end.
            waiting.push(entry);
            issues.length = 0;
            await how.progress(later.length);
            continue;
          }
          if (!parsed.success) {
            // Without a check before (a whole campaign): the content's rules refuse the record.
            for (const issue of parsed.error.issues) issues.push({ path: issue.path.join("."), code: "INVALID" });
            throw parsed.error;
          }
          const command = parsed.data;
          const stated = statedOf(record, this.refs(prepared, [], placement, matchRows));

          if (action === "OVERWRITE" && match) {
            await definition.update(writer, match.assetId, command);

            if (prepared.run?.dataset) {
              mediaStored += await this.completeEntry(prepared, archive, writer, entry, stated, match.assetId, how.storedMedia, issues, journal);
            } else if (Object.keys(stated).length > 0) {
              await this.complete.execute(writer.context, { campaignId: writer.campaignId, assetId: match.assetId, tagNames: [], ...stated, media: [] });
            }
            result.outcome = "UPDATED";
          } else {
            const created = await definition.create(writer, command, record);

            placed.set(entry.key, { assetId: created.assetId, rowId: created.id });
            pending.delete(entry.key);
            result.assetId = created.assetId;
            result.outcome = action === "COPY" ? "COPIED" : "CREATED";
            if (created.issues) issues.push(...created.issues);
            if (action === "CREATE") {
              const origin = prepared.index.get(entry.key)?.originId ?? entry.key;

              await this.repository.createOrigin(this.db, { assetId: created.assetId, campaignId: writer.campaignId, originAssetId: origin });
            }
            await journal?.noteEntry(file, entry.key, { assetId: created.assetId, rowId: created.id, result, complete: false, later: deferred });
            try {
              mediaStored += await this.completeEntry(prepared, archive, writer, entry, stated, created.assetId, how.storedMedia, issues, journal);
            } catch (error) {
              // The entry exists; only its tags or pictures are missing, said with the reason.
              result.error = errorOf(error, writer.campaignId);
              issues.push({ path: "media", code: "MEDIA_MISSING" });
            }
          }
          if (deferred) later.push(entry);
          if (journal && writes(result.outcome)) {
            const place = placed.get(entry.key);

            await journal.noteEntry(file, entry.key, { assetId: result.assetId, rowId: place?.rowId ?? null, result, complete: true, later: deferred });
          }
        }
      } catch (error) {
        result.outcome = "FAILED";
        result.error = errorOf(error, writer.campaignId);
        result.issues = mergeIssues(issues, refusedFields(error));
        pending.delete(entry.key);
      }
      await how.progress(later.length);
    }

    return { results, later, waiting, placement, matchRows, mediaStored };
  }

  /** Tags, licence, language and pictures of a created entry; answers how many files it stored. */
  private async completeEntry(
    prepared: Prepared,
    archive: ImportArchive,
    writer: ImportWriter,
    entry: Entry,
    stated: StatedDetails,
    assetId: string,
    stored: Map<string, string>,
    issues: ImportIssue[],
    journal?: ImportJournal | undefined,
    /** Completing an entry a run that was cut off created: only what isn't there yet is added. */
    resumed = false,
  ): Promise<number> {
    const tagNames = Array.isArray(entry.record.tags) ? entry.record.tags.filter((name): name is string => typeof name === "string") : [];
    const media: ImportMediaAssignment[] = [];
    let count = 0;

    for (const file of this.mediaOf(prepared, entry.record, archive, issues)) {
      if (file.shared) {
        media.push({ ...file.assignment, mediaId: file.mediaId });
        continue;
      }
      let mediaId = stored.get(file.mediaId);

      if (!mediaId && prepared.run?.dataset) {
        mediaId = (await this.media.findStored({ campaignId: writer.campaignId, sha256: await sha256Of(file), mimeType: file.mimeType })) ?? undefined;
        if (mediaId) stored.set(file.mediaId, mediaId);
      }
      if (!mediaId) {
        mediaId = await this.media.store({
          campaignId: writer.campaignId,
          viewer: writer.context,
          file: mediaFileOf(file.record, { mimeType: file.mimeType, sizeBytes: file.sizeBytes, open: file.open, path: file.path }),
        });
        stored.set(file.mediaId, mediaId);
        await journal?.noteMedia(file.mediaId, mediaId);
        count += 1;
      }

      media.push({
        ...file.assignment,
        ...(prepared.run?.dataset
          ? {
              title: file.assignment.title ?? textOf(file.record.title) ?? null,
              altText: file.assignment.altText ?? textOf(file.record.altText) ?? null,
            }
          : {}),
        mediaId,
      });
    }

    for (const name of ["license", "language", "translations"] as const) {
      const written = (entry.record.asset as Record<string, unknown> | undefined)?.[name];
      if (written !== undefined && stated[name] === undefined) issues.push({ path: `asset.${name}`, code: "INVALID" });
    }
    if (prepared.run?.dataset || resumed) {
      const whole = Array.isArray(entry.record.media) && media.length === entry.record.media.length;
      const changed = await this.changedMedia(writer.db, assetId, media);
      const refused = await this.complete.execute(writer.context, {
        campaignId: writer.campaignId,
        assetId,
        tagNames,
        ...stated,
        media: changed.media,
        endedMediaIds: whole ? changed.endedMediaIds : [],
      });

      if (refused > 0) issues.push({ path: "media", code: "MEDIA_MISSING" });
    } else if (tagNames.length > 0 || media.length > 0 || stated.license || stated.language || stated.translations) {
      const refused = await this.complete.execute(writer.context, { campaignId: writer.campaignId, assetId, tagNames, ...stated, media });

      if (refused > 0) issues.push({ path: "media", code: "MEDIA_MISSING" });
    }

    return count;
  }

  /** What makes the content's pictures those of the file: assignments to add and those to end. */
  private async changedMedia(db: AppDatabase, assetId: string, wanted: readonly ImportMediaAssignment[]) {
    const current = await this.media.assignmentsOf(db, assetId);
    const same = (one: ImportMediaAssignment, other: ImportMediaAssignment) =>
      (["mediaId", "role", "title", "caption", "altText", "language", "visibility", "isPrimary", "displayOrder"] as const).every(
        (name) => (one[name] ?? null) === (other[name] ?? null),
      ) && isDeepStrictEqual(one.translations ?? {}, other.translations ?? {}) && isDeepStrictEqual(one.crop ?? null, other.crop ?? null);

    return {
      media: wanted.filter((assignment) => !current.some((existing) => same(existing, assignment))),
      endedMediaIds: current.filter((existing) => !wanted.some((assignment) => same(existing, assignment))).map((existing) => existing.id),
    };
  }

  /** The entry's pictures whose files the ZIP holds (the others noted as missing). */
  private mediaOf(prepared: Prepared, record: ImportRecord, archive: ImportArchive, issues: ImportIssue[]) {
    const assignments = Array.isArray(record.media) ? (record.media as ImportMediaAssignment[]) : [];
    const files = [];

    for (const assignment of assignments) {
      if (typeof assignment?.mediaId === "string" && prepared.shared.has(assignment.mediaId)) {
        files.push({ mediaId: assignment.mediaId, assignment, shared: true as const });
        continue;
      }
      const file = typeof assignment?.mediaId === "string" ? prepared.mediaFiles.get(assignment.mediaId) : undefined;
      const content = file ? archive.media(file.path) : null;

      if (!file || !content) {
        // An export without media has none: the pictures stay out without a word for each.
        if (prepared.hasMedia) issues.push({ path: "media", code: "MEDIA_MISSING" });
        continue;
      }
      files.push({ mediaId: assignment.mediaId, assignment, shared: false as const, ...file, sizeBytes: content.sizeBytes, open: content.open });
    }

    return files;
  }

  private refs(
    prepared: Prepared,
    issues: ImportIssue[],
    placement: Placement,
    matchRows: ReadonlyMap<string, string> = new Map(),
    onPending: () => void = () => {},
  ): ImportRefs & { withMentions(record: ImportRecord): ImportRecord } {
    const keys = new Set(prepared.entries.map((entry) => entry.key));
    const missing = (path: string) => {
      issues.push({ path, code: "REFERENCE_MISSING" });
      return null;
    };
    /** Where content an asset id names is: an entry placed or pending, else what the campaign has. */
    const find = (assetId: string): { assetId: string; rowId: string | null; assetType: string } | "pending" | undefined => {
      if (keys.has(assetId)) {
        const place = placement(assetId);

        if (place === "pending") return place;
        if (place) return { ...place, assetType: prepared.definition.assetType };
      } else if (prepared.run) {
        const file = prepared.index.get(assetId)?.file;

        // Content of a kind written later in this campaign: this entry is written again then.
        if (file && prepared.run.pendingFiles.has(file) && !(prepared.run.dataset && prepared.matches.has(assetId))) return "pending";
        const built = prepared.run.built.get(assetId);

        if (built) return built;
      }
      const match = prepared.matches.get(assetId);

      return match ? { assetId: match.assetId, rowId: matchRows.get(match.assetId) ?? null, assetType: match.assetType } : undefined;
    };
    const asset = (path: string, named: unknown, types: readonly string[]): string | null => {
      if (named == null) return null;
      if (typeof named !== "string" || named === "") return missing(path);
      // A hand-written id means the entry keyed by it (`referenceKey`).
      const assetId = referenceKey(named);
      const found = find(assetId);

      if (found === "pending") {
        onPending();
        return null;
      }

      return found && types.includes(found.assetType) ? found.assetId : missing(path);
    };

    const ownRow = (path: string, rowId: unknown): string | null => {
      if (rowId == null) return null;
      const assetId = typeof rowId === "string" ? prepared.rows.get(`${prepared.definition.file}:${rowId}`) : undefined;
      const found = assetId ? find(assetId) : undefined;

      if (found === "pending") {
        onPending();
        return null;
      }

      return found?.rowId ?? missing(path);
    };

    return {
      asset,
      assets: (path, ids, types) =>
        (Array.isArray(ids) ? ids : [])
          .map((id, index) => asset(`${path}.${index}`, id, types))
          .filter((id): id is string => id !== null),
      row: (path, rowId) => ownRow(path, rowId),
      rowIn: (file, path, rowId) => {
        if (rowId == null) return null;
        if (file === prepared.definition.file) return ownRow(path, rowId);
        const written = typeof rowId === "string" ? prepared.run?.rows.get(`${file}:${rowId}`) : undefined;

        if (written) return written;
        if (prepared.run?.pendingFiles.has(file)) {
          onPending();
          return null;
        }

        return missing(path);
      },
      names: (value): value is string => isExportId(value) || (typeof value === "string" && prepared.index.has(referenceKey(value))),
      misfit: (path) => {
        issues.push({ path, code: "REFERENCE_MISFIT" });
      },
      related: (file, match) => (prepared.files.get(file) ?? []).find(match),
      // Mentions of content name it where it is now; what didn't come along becomes its plain name.
      // People are the same accounts everywhere, so their mentions stay.
      withMentions: (record) =>
        replaceMentionsDeep(record, (mention) => {
          if (mention.type === "user") return mention.id;
          const found = find(referenceKey(mention.id));

          if (found === "pending") {
            onPending();
            return null;
          }

          return found ? found.assetId : null;
        }),
    };
  }

  /** Reads the file's records, finds the entries and what they name in the campaign. */
  private async prepare(campaignId: string, contentType: string, archive: ImportArchive, run: CampaignRun | null = null): Promise<Prepared> {
    const definition = this.imports.find(contentType);

    if (!definition) throw new ImportFileError("empty", "Unknown kind of content");

    const index = new Map<string, Indexed>();
    const rows = new Map<string, string>();

    for (const [file, records] of archive.files) {
      for (const record of records) {
        const assetId = isExportId(record.assetId) ? record.assetId : null;
        const asset = typeof record.asset === "object" && record.asset !== null ? (record.asset as Record<string, unknown>) : null;

        if (!assetId || !asset) continue;
        const rowId = typeof record.id === "string" ? record.id : null;

        index.set(assetId, {
          file,
          record,
          rowId,
          // A hand-written entry says what it is by the file it stands in.
          assetType: typeof asset.type === "string" ? asset.type : (this.imports.find(file)?.assetType ?? null),
          name: typeof asset.title === "string" ? asset.title : null,
          originId: isExportId(record.origin) ? record.origin : assetId,
        });
        if (rowId) rows.set(`${file}:${rowId}`, assetId);
      }
    }

    const records = archive.files.get(definition.file) ?? [];

    if (records.length === 0) throw new ImportFileError("empty", "The file holds no entries of this kind");

    const entries: Entry[] = records.map((record, position) => {
      const own = isExportId(record.assetId) ? record.assetId : null;
      const key = own ?? nameBasedUuid(ENTRY_KEY_NAMESPACE, `${definition.file}:${position}`);
      const asset = (record.asset ?? {}) as Record<string, unknown>;

      if (!own) {
        // A hand-written entry: known by its position, typed as what is imported.
        record.assetId = key;
        index.set(key, {
          file: definition.file,
          record,
          rowId: typeof record.id === "string" ? record.id : null,
          assetType: definition.assetType,
          name: typeof asset.title === "string" ? asset.title : null,
          originId: key,
        });
        if (typeof record.id === "string") rows.set(`${definition.file}:${record.id}`, key);
      }

      return { key, record, name: typeof asset.title === "string" ? asset.title : "", names: new Set<string>() };
    });

    const mediaFiles = new Map<string, Prepared["mediaFiles"] extends Map<string, infer V> ? V : never>();

    for (const record of archive.files.get("media-files") ?? []) {
      if (typeof record.id === "string" && typeof record.file === "string" && typeof record.mimeType === "string") {
        mediaFiles.set(record.id, {
          path: record.file,
          mimeType: record.mimeType,
          sizeBytes: typeof record.sizeBytes === "number" ? record.sizeBytes : 0,
          record,
        });
      }
    }

    const hasMedia = [...mediaFiles.values()].some((file) => archive.media(file.path) !== null);
    const shared = await this.sharedMediaOf(archive);
    const prepared: Prepared = { definition, entries, index, rows, matches: new Map(), mediaFiles, files: archive.files, hasMedia, shared, run };

    // Every id the entries name (and the entries themselves) looked up once in the campaign.
    const named = new Set<string>(entries.map((entry) => entry.key));
    const keys = new Set(named);

    for (const entry of entries) {
      const spy: ImportRefs = {
        asset: (_path, value) => {
          if (typeof value === "string" && value !== "") {
            const id = referenceKey(value);

            named.add(id);
            if (keys.has(id) && id !== entry.key) entry.names.add(id);
          }
          return null;
        },
        assets: (_path, ids) => {
          for (const id of Array.isArray(ids) ? ids : []) spy.asset("", id, []);
          return [];
        },
        row: (_path, rowId) => {
          const assetId = typeof rowId === "string" ? rows.get(`${definition.file}:${rowId}`) : undefined;

          if (assetId) spy.asset("", assetId, []);
          return null;
        },
        rowIn: (file, _path, rowId) => {
          const assetId = typeof rowId === "string" ? rows.get(`${file}:${rowId}`) : undefined;

          if (assetId) spy.asset("", assetId, []);
          return null;
        },
        names: (value): value is string => isExportId(value) || (typeof value === "string" && index.has(referenceKey(value))),
        misfit: () => {},
        related: (file, match) => (archive.files.get(file) ?? []).find(match),
      };

      try {
        definition.toCommand(entry.record, spy);
      } catch {
        // A record the module can't read at all is reported by the check, with the real refs.
      }
    }
    prepared.matches = await this.match(campaignId, [...named], index, keys, definition.assetType, archive.systemReferences, !run?.dataset);

    return prepared;
  }

  /**
   * Content of the campaign for ids of the file: the same content (its id, or an origin it came
   * from), else content of the same kind and name; for ids that aren't entries also global content.
   */
  /**
   * The campaign's copies of global content a file describes (an export from before campaigns held
   * copies): its counterpart in the campaign's ruleset, then the copy the official package made of
   * it. Answers by the described id; what has no copy is missing.
   */
  private async copiesOf(db: AppDatabase, campaignId: string, described: readonly SystemReference[]): Promise<Map<string, string>> {
    const counterparts = await this.assets.findSystemCounterparts(db, campaignId, described);
    const copies = new Map(
      (await this.repository.findByOrigins(db, campaignId, [...counterparts.values()])).map((row) => [row.originAssetId, row.assetId]),
    );
    const result = new Map<string, string>();

    for (const [named, counterpart] of counterparts) {
      const copy = copies.get(counterpart);

      if (copy) result.set(named, copy);
    }

    return result;
  }

  private async match(
    campaignId: string,
    ids: string[],
    index: Map<string, Indexed>,
    keys: Set<string>,
    entryType: string,
    systemReferences: readonly SystemReference[],
    byNameToo: boolean,
  ): Promise<Map<string, Match>> {
    const matches = new Map<string, Match>();
    const typeOf = (id: string) => (keys.has(id) ? entryType : index.get(id)?.assetType ?? null);
    // Global content the file describes: the campaign's copy of its counterpart in the campaign's
    // ruleset (another edition's, or the same content of another installation), never an entry.
    const wanted = new Set(ids);
    const described = systemReferences.filter((reference) => wanted.has(reference.assetId) && !keys.has(reference.assetId));
    const counterparts = await this.copiesOf(this.db, campaignId, described);
    const counterpartRows = await this.assets.findMany([...new Set(counterparts.values())], this.db);

    for (const reference of described) {
      const asset = counterpartRows.get(counterparts.get(reference.assetId) ?? "");

      if (asset) matches.set(reference.assetId, { assetId: asset.id, name: asset.title, assetType: asset.assetType, by: "ID" });
    }
    const describedIds = new Set(described.map((reference) => reference.assetId));
    const byId = await this.assets.findMany(ids, this.db);

    for (const id of ids) {
      // Described global content without a counterpart here is missing, even if the id exists.
      if (describedIds.has(id)) continue;
      const asset = byId.get(id);
      const expected = typeOf(id);

      if (!asset || (expected && asset.assetType !== expected)) continue;
      if (asset.campaignId === campaignId) matches.set(id, { assetId: asset.id, name: asset.title, assetType: asset.assetType, by: "ORIGIN" });
    }

    const open = ids.filter((id) => !matches.has(id) && !describedIds.has(id));
    const originOf = (id: string) => index.get(id)?.originId ?? id;
    const origins = await this.repository.findByOrigins(this.db, campaignId, open.flatMap((id) => [id, originOf(id)]));
    const byOrigin = await this.assets.findMany(origins.map((origin) => origin.assetId), this.db);
    const originAssets = new Map<string, string>();

    for (const origin of origins) {
      const asset = byOrigin.get(origin.assetId);

      if (asset && asset.campaignId === campaignId) originAssets.set(origin.originAssetId, asset.id);
    }
    // The content an origin itself names, when it was exported from this campaign before.
    const originRows = await this.assets.findMany(open.map(originOf).filter((origin) => !originAssets.has(origin)), this.db);

    for (const id of open) {
      const origin = originOf(id);
      const assetId = originAssets.get(origin) ?? originAssets.get(id) ?? (originRows.get(origin)?.campaignId === campaignId ? origin : undefined);
      const asset = assetId ? (byOrigin.get(assetId) ?? originRows.get(assetId)) : undefined;
      const expected = typeOf(id);

      if (asset && (!expected || asset.assetType === expected)) {
        matches.set(id, { assetId: asset.id, name: asset.title, assetType: asset.assetType, by: "ORIGIN" });
      }
    }

    if (!byNameToo) return matches;
    const byName = ids.filter((id) => !matches.has(id) && typeOf(id) && index.get(id)?.name);
    const types = [...new Set(byName.map((id) => typeOf(id) as string))];
    const named = await this.assets.listByNames(this.db, campaignId, types, byName.map((id) => index.get(id)?.name as string));

    for (const id of byName) {
      const name = (index.get(id)?.name as string).toLowerCase();
      const asset = named.find((candidate) => candidate.assetType === typeOf(id) && candidate.title.toLowerCase() === name);

      if (asset) matches.set(id, { assetId: asset.id, name: asset.title, assetType: asset.assetType, by: "NAME" });
    }

    return matches;
  }
}

type StatedDetails = { license?: ContentLicense | null; language?: ContentLanguage | null; translations?: ContentTranslations };

/** The translated texts under the places this campaign's rows have: a way's note is found by the place it leads to. */
function placedTranslations(translations: ContentTranslations, refs: ImportRefs): ContentTranslations {
  const placed = (path: string): string | null => {
    let known = true;
    const moved = path.replace(/(?<=^|\/)targetId:([^/~]+)/g, (_segment, rowId: string) => {
      const row = refs.row(path, rowId);

      known &&= row !== null;
      return `targetId:${row}`;
    });

    return known ? moved : null;
  };

  return Object.fromEntries(
    Object.entries(translations).map(([language, translation]) => [
      language,
      {
        ...translation,
        texts: Object.fromEntries(
          Object.entries(translation.texts).flatMap(([path, text]) => {
            const place = placed(path);

            return place === null ? [] : [[place, text]];
          }),
        ),
      },
    ]),
  );
}

/**
 * The licence, the language and the translations the file states for a record: `null` where it states none on purpose,
 * left out where it says nothing (older files) or nothing valid.
 */
function statedOf(record: ImportRecord, refs: ImportRefs): StatedDetails {
  const asset = record.asset as { license?: unknown; language?: unknown; translations?: unknown } | undefined;
  const license = asset?.license === undefined ? undefined : ContentLicenseSchema.nullable().safeParse(asset.license).data;
  const language = asset?.language === undefined ? undefined : ContentLanguageSchema.nullable().safeParse(asset.language).data;
  const translations = asset?.translations === undefined ? undefined : ContentTranslationsSchema.safeParse(asset.translations).data;

  return {
    ...(license === undefined ? {} : { license }),
    ...(language === undefined ? {} : { language }),
    ...(translations === undefined ? {} : { translations: placedTranslations(translations, refs) }),
  };
}

async function sha256Of(file: { open: () => Promise<Readable> }): Promise<string> {
  const hash = createHash("sha256");

  for await (const chunk of await file.open()) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

/** A media file of the export as the media module stores it. */
function mediaFileOf(
  record: ImportRecord,
  file: { mimeType: string; sizeBytes: number; open: () => Promise<Readable>; path?: string; file?: unknown },
) {
  const path = typeof file.path === "string" ? file.path : typeof record.file === "string" ? record.file : "file";

  return {
    originalName: typeof record.originalName === "string" ? record.originalName : (path.split("/").at(-1) ?? "file"),
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    title: typeof record.title === "string" ? record.title : null,
    altText: typeof record.altText === "string" ? record.altText : null,
    durationSeconds: typeof record.durationSeconds === "number" ? record.durationSeconds : null,
    open: file.open,
  };
}

/** The action for an entry: its own choice, else new ones created and duplicates by the strategy. */
function actionOf(entry: Pick<ImportPreviewEntry, "key" | "status" | "suggested"> | undefined, options: ImportOptions): ImportEntryAction {
  if (!entry) return "SKIP";
  const chosen = options.actions[entry.key] ?? entry.suggested;

  if (entry.status === "NEW") return chosen === "SKIP" ? "SKIP" : "CREATE";

  return chosen && chosen !== "CREATE" ? chosen : options.strategy;
}

function createsContent(action: ImportEntryAction): boolean {
  return action === "CREATE" || action === "COPY";
}

/** Entries after the entries they name, where the names don't go round in circles. */
function ordered(entries: Entry[]): Entry[] {
  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const done = new Set<string>();
  const visiting = new Set<string>();
  const result: Entry[] = [];
  const visit = (entry: Entry) => {
    if (done.has(entry.key) || visiting.has(entry.key)) return;
    visiting.add(entry.key);
    for (const key of entry.names) {
      const named = byKey.get(key);

      if (named) visit(named);
    }
    visiting.delete(entry.key);
    done.add(entry.key);
    result.push(entry);
  };

  for (const entry of entries) visit(entry);

  return result;
}

function mergeIssues(first: ImportIssue[], second: ImportIssue[]): ImportIssue[] {
  const seen = new Set(first.map((issue) => `${issue.code}:${issue.path}`));

  return [...first, ...second.filter((issue) => !seen.has(`${issue.code}:${issue.path}`))];
}

/** The fields a module's error names (`details` or `details.issues`, each with its `path`). */
function refusedFields(error: unknown): ImportIssue[] {
  if (!(error instanceof AppError)) return [];
  const details = (error as { details?: unknown }).details;
  const listed = Array.isArray(details) ? details : (details as { issues?: unknown } | null | undefined)?.issues;

  return (Array.isArray(listed) ? listed : []).flatMap((issue: { path?: unknown } | null) =>
    Array.isArray(issue?.path) && issue.path.length > 0 ? [{ path: issue.path.join(".").slice(0, 300), code: "INVALID" as const }] : [],
  );
}

/**
 * What an entry's failure says: the module's error code and reason. The entry fails alone (the
 * others go on), so an unexpected error is reported here rather than thrown.
 */
function errorOf(error: unknown, campaignId: string): { code: string; reason: string | null } {
  if (error instanceof AppError) {
    const details = (error as { details?: unknown }).details;
    const reason = typeof details === "object" && details !== null ? (details as { reason?: unknown }).reason : undefined;

    return { code: error.code, reason: typeof reason === "string" ? reason : null };
  }
  if (error instanceof ZodError) return { code: "VALIDATION_ERROR", reason: null };
  reportErrorInContext(error, "Importing an entry failed", { task: "import-export.import", campaignId });

  return { code: "INTERNAL_ERROR", reason: null };
}

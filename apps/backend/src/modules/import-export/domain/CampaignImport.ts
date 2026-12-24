import { z } from "zod";

/**
 * What an import of one kind of content found in its file (the preview the worker writes after the
 * check), what the person chose for it, and how it went. Stored as jsonb on `campaign_imports`.
 */

/** What happens to content that is already in the campaign (same origin, else same kind and name). */
const IMPORT_STRATEGIES = ["SKIP", "OVERWRITE", "COPY"] as const;
const ImportStrategySchema = z.enum(IMPORT_STRATEGIES);

/** What happens to one entry: new ones are created or left out, duplicates as the strategies. */
const IMPORT_ENTRY_ACTIONS = ["CREATE", ...IMPORT_STRATEGIES] as const;
const ImportEntryActionSchema = z.enum(IMPORT_ENTRY_ACTIONS);
export type ImportEntryAction = z.infer<typeof ImportEntryActionSchema>;

/**
 * Something the check noticed at an entry: `REFERENCE_MISSING` (content it names isn't in the file
 * nor the campaign: the field is emptied), `MEDIA_MISSING` (a picture whose file the ZIP lacks),
 * `INVALID` (a value the content's own rules refuse: the entry can't be imported), `ANSWERS_DROPPED`
 * (a character's answers its rules here refuse: created without them, its choices open).
 */
const IMPORT_ISSUE_CODES = ["REFERENCE_MISSING", "REFERENCE_MISFIT", "MEDIA_MISSING", "INVALID", "ANSWERS_DROPPED"] as const;
const ImportIssueSchema = z.strictObject({
  path: z.string().max(300),
  code: z.enum(IMPORT_ISSUE_CODES),
});
export type ImportIssue = z.infer<typeof ImportIssueSchema>;

const ImportMatchSchema = z.strictObject({
  assetId: z.uuid(),
  name: z.string(),
  /** Same origin (the content was exported from here or imported before), or only the same name. */
  by: z.enum(["ORIGIN", "NAME"]),
});

const ImportPreviewEntrySchema = z.strictObject({
  /** The entry's asset id in the file. */
  key: z.uuid(),
  /** For an import of several kinds: the data file (kind) the entry came from. */
  file: z.string().optional(),
  name: z.string(),
  status: z.enum(["NEW", "DUPLICATE"]),
  match: ImportMatchSchema.nullable(),
  issues: z.array(ImportIssueSchema),
  /** An entry with an `INVALID` issue can't be imported. */
  invalid: z.boolean(),
  mediaFiles: z.number().int().min(0),
  mediaBytes: z.number().int().min(0),
  /** What is done with the entry unless the person chooses otherwise (an update suggests per entry). */
  suggested: ImportEntryActionSchema.optional(),
  /**
   * For an update: the entry against the version the campaign holds (`NEW`, `CHANGED` with the
   * parts that changed, null when the version held can't be compared, or `UNCHANGED`) and what the
   * campaign changed in its copy since the package wrote it (history field names).
   */
  update: z
    .strictObject({
      change: z.enum(["NEW", "CHANGED", "UNCHANGED"]),
      sourceFields: z.array(z.string()).nullable(),
      localChanges: z.array(z.strictObject({ entityType: z.string(), field: z.string() })),
    })
    .optional(),
});
export type ImportPreviewEntry = z.infer<typeof ImportPreviewEntrySchema>;

/**
 * What an export of a whole campaign holds, as its manifest names it: the campaign, its ruleset
 * (by code and edition, to preselect the one here) and the records per data file.
 */
const ImportCampaignSchema = z.strictObject({
  name: z.string(),
  description: z.string().nullable(),
  ruleset: z.strictObject({ code: z.string(), editionYear: z.number().int() }).nullable(),
  files: z.array(z.strictObject({ file: z.string(), records: z.number().int().min(0) })),
});

const DatasetEntrySchema = z.strictObject({ file: z.string(), name: z.string() });

/** At most this many entries of a list are kept in a dataset's summary; `total` counts all. */
export const DATASET_LISTED_ENTRIES = 500;

function datasetList<T extends z.ZodType>(entry: T) {
  return z.strictObject({ total: z.number().int().min(0), entries: z.array(entry).max(DATASET_LISTED_ENTRIES) });
}

/**
 * What an import of a dataset into official content found (the check) or did (the write):
 * counts of what is created, written again and already as the file says, and the entries needing a
 * look, named: content kept because it was changed, archived or deleted here, or came without a
 * note of its last run (`UNKNOWN`); entries refused; entries written with something missing.
 */
const DatasetSummarySchema = z.strictObject({
  created: z.number().int().min(0),
  updated: z.number().int().min(0),
  /** Only after writing: entries that were as the file says already. */
  unchanged: z.number().int().min(0),
  kept: datasetList(
    DatasetEntrySchema.extend({ reason: z.enum(["CHANGED", "ARCHIVED", "DELETED", "UNKNOWN"]), fields: z.array(z.string()) }),
  ),
  /** Kept entries that overwriting would write (all but archived ones). */
  overwritable: z.number().int().min(0),
  failed: datasetList(DatasetEntrySchema.extend({ error: z.string(), issues: z.array(ImportIssueSchema) })),
  notes: datasetList(DatasetEntrySchema.extend({ issues: z.array(ImportIssueSchema) })),
  mediaFiles: z.number().int().min(0),
});
export type DatasetSummary = z.infer<typeof DatasetSummarySchema>;

export const ImportPreviewSchema = z.strictObject({
  /** Per entry; empty for a whole campaign (everything in it is new). */
  entries: z.array(ImportPreviewEntrySchema),
  /** For a whole campaign: what the export holds. */
  campaign: ImportCampaignSchema.optional(),
  /** Files that would come with the entries (only of entries that are created). */
  mediaFiles: z.number().int().min(0),
  mediaBytes: z.number().int().min(0),
  /** For an update: the versions it moves between. */
  update: z.strictObject({ installId: z.uuid(), from: z.string().nullable(), to: z.string() }).optional(),
  /** For an update: copies whose entry the new version no longer holds; they stay as they are. */
  dropped: z.array(z.strictObject({ assetId: z.uuid(), name: z.string(), file: z.string() })).optional(),
  /** For a dataset (official content): what writing it would do; `entries` stays empty. */
  dataset: DatasetSummarySchema.optional(),
});
export type ImportPreview = z.infer<typeof ImportPreviewSchema>;

export const ImportOptionsSchema = z.strictObject({
  strategy: ImportStrategySchema,
  /**
   * Choices per entry (`key`), over the entry's `suggested` action and the strategy; new entries take `CREATE` or `SKIP`.
   * A dataset takes no choices: `OVERWRITE` writes over content changed or deleted here too, `SKIP` keeps it.
   */
  actions: z.record(z.uuid(), ImportEntryActionSchema),
  /** For a whole campaign: the name and ruleset it was created with. */
  campaign: z.strictObject({ name: z.string(), rulesetId: z.uuid() }).optional(),
});
export type ImportOptions = z.infer<typeof ImportOptionsSchema>;

const IMPORT_OUTCOMES = ["CREATED", "UPDATED", "COPIED", "SKIPPED", "FAILED"] as const;
const ImportResultEntrySchema = z.strictObject({
  key: z.uuid(),
  /** For a whole campaign or several kinds: the data file (kind) the entry came from. */
  file: z.string().optional(),
  name: z.string(),
  outcome: z.enum(IMPORT_OUTCOMES),
  assetId: z.uuid().nullable(),
  /** Why it failed: the error code and, where the API names one, its reason. */
  error: z.strictObject({ code: z.string(), reason: z.string().nullable() }).nullable(),
  issues: z.array(ImportIssueSchema),
});
export type ImportResultEntry = z.infer<typeof ImportResultEntrySchema>;

export const ImportResultSchema = z.strictObject({
  /** Per entry; for a whole campaign only those that failed or came with notes. */
  entries: z.array(ImportResultEntrySchema),
  /** For a whole campaign: per data file how its entries went. */
  files: z.array(z.strictObject({ file: z.string(), written: z.number().int().min(0), skipped: z.number().int().min(0), failed: z.number().int().min(0) })).optional(),
  mediaFiles: z.number().int().min(0),
  /** For a dataset (official content): what writing it did; `entries` stays empty. */
  dataset: DatasetSummarySchema.optional(),
});
export type ImportResult = z.infer<typeof ImportResultSchema>;

/** Why a whole import failed, as a code the frontend explains. */
/** Why an import failed; `ids`: two entries of a hand-written file share one `id`. */
export type ImportFailure = "format" | "version" | "empty" | "ids" | "tooLarge" | "storage" | "unexpected" | "stale" | "interrupted" | "storageFull";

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
 * `INVALID` (a value the content's own rules refuse: the entry can't be imported).
 */
const IMPORT_ISSUE_CODES = ["REFERENCE_MISSING", "MEDIA_MISSING", "INVALID"] as const;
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
  name: z.string(),
  status: z.enum(["NEW", "DUPLICATE"]),
  match: ImportMatchSchema.nullable(),
  issues: z.array(ImportIssueSchema),
  /** An entry with an `INVALID` issue can't be imported. */
  invalid: z.boolean(),
  mediaFiles: z.number().int().min(0),
  mediaBytes: z.number().int().min(0),
});
export type ImportPreviewEntry = z.infer<typeof ImportPreviewEntrySchema>;

export const ImportPreviewSchema = z.strictObject({
  entries: z.array(ImportPreviewEntrySchema),
  /** Files that would come with the entries (only of entries that are created). */
  mediaFiles: z.number().int().min(0),
  mediaBytes: z.number().int().min(0),
});
export type ImportPreview = z.infer<typeof ImportPreviewSchema>;

export const ImportOptionsSchema = z.strictObject({
  strategy: ImportStrategySchema,
  /** Choices per entry (`key`), over the strategy; new entries take `CREATE` or `SKIP`. */
  actions: z.record(z.uuid(), ImportEntryActionSchema),
});
export type ImportOptions = z.infer<typeof ImportOptionsSchema>;

const IMPORT_OUTCOMES = ["CREATED", "UPDATED", "COPIED", "SKIPPED", "FAILED"] as const;
const ImportResultEntrySchema = z.strictObject({
  key: z.uuid(),
  name: z.string(),
  outcome: z.enum(IMPORT_OUTCOMES),
  assetId: z.uuid().nullable(),
  /** Why it failed: the error code and, where the API names one, its reason. */
  error: z.strictObject({ code: z.string(), reason: z.string().nullable() }).nullable(),
  issues: z.array(ImportIssueSchema),
});
export type ImportResultEntry = z.infer<typeof ImportResultEntrySchema>;

export const ImportResultSchema = z.strictObject({
  entries: z.array(ImportResultEntrySchema),
  mediaFiles: z.number().int().min(0),
});
export type ImportResult = z.infer<typeof ImportResultSchema>;

/** Why a whole import failed, as a code the frontend explains. */
export type ImportFailure = "format" | "version" | "empty" | "storage" | "unexpected" | "stale";

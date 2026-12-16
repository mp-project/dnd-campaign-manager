import { and, asc, eq, getTableColumns, isNull, type SQL } from "drizzle-orm";
import { getTableConfig, type PgColumn, type PgTable } from "drizzle-orm/pg-core";

import type { AppDatabase } from "#core/db/pool";

/** What an export reads with: the campaign, who asked, and whether files go along. */
export type ExportContext = {
  db: AppDatabase;
  /** Null for the official package: global content instead of a campaign's. */
  campaignId: string | null;
  /** The game master or editor who asked for the export. */
  actorId: string;
  includeMedia: boolean;
  /**
   * Content that stays out (another player's private notes): its asset parts, links and pictures
   * are left out too. Filled before the files are read.
   */
  hiddenAssetIds: ReadonlySet<string>;
};

/** What the builder fills in itself. */
export type ExportRequest = Omit<ExportContext, "hiddenAssetIds">;

export type ExportRecord = Record<string, unknown>;

/**
 * One file of the export (`data/<name>.json`): the rows of one table, or of one content type.
 * The module reads them itself, so its own rules decide what leaves (private notes, the players a
 * row names). `createdBy`, `updatedBy`, `version`, `deletedAt` and `campaignId` are dropped by the
 * export; other account columns are the module's to clear.
 */
type ExportFileDefinition = {
  module: string;
  /** File name without extension, unique in the export (`locations`, `location-markers`). */
  name: string;
  /** The tables the file covers; a test checks that every table with campaign rows is named once. */
  tables: readonly string[];
  /**
   * Rows of a content type: each carries `assetId`, and the asset's parts (name and status, tags,
   * pictures) are attached under their keys, so the file can be imported on its own.
   */
  content?: boolean;
  rows(context: ExportContext): Promise<ExportRecord[]>;
};

/** A part of the content's asset attached to every content record (`asset`, `tags`, `media`). */
type ExportAssetPart = {
  module: string;
  key: string;
  tables: readonly string[];
  of(context: ExportContext, assetIds: readonly string[]): Promise<ReadonlyMap<string, unknown>>;
};

/** A stored object that goes into the export as a file of its own (pictures, music). */
type ExportAttachment = { path: string; storageKey: string; sizeBytes: number };

type ExportAttachmentsDefinition = {
  module: string;
  list(context: ExportContext): Promise<ExportAttachment[]>;
};

/**
 * Global rule content the exported content refers to, named so another campaign can find its own
 * copy (by type and slug, else by family in its ruleset) instead of by id.
 */
export type ExportSystemReference = {
  assetId: string;
  assetType: string;
  slug: string;
  title: string;
  family: string | null;
  rulesets: { code: string; editionYear: number | null }[];
};

/** Ids of other content the exported content names (references, link ends); global ones are described. */
type ExportReferencedAssets = {
  module: string;
  of(context: ExportContext, assetIds: readonly string[]): Promise<string[]>;
};

/** Describes the global content among ids (the assets module). */
type ExportSystemAssetDescriber = (context: ExportContext, assetIds: readonly string[]) => Promise<ExportSystemReference[]>;

/** Content of a module that stays out of the export, with everything attached to it. */
type ExportHiddenAssets = {
  module: string;
  of(context: ExportRequest & { campaignId: string }): Promise<string[]>;
};

/** Tables with campaign rows that stay out of every export, each with its reason. */
type ExportExclusion = { module: string; tables: readonly string[]; reason: string };

/**
 * What a campaign export consists of. Every module with rows of a campaign registers here in its
 * `Setup.ts`: the files it contributes, or the tables it leaves out and why
 * (`tests/integration/import-export.exports.http.test.ts` checks that no table with campaign rows is forgotten).
 */
export class CampaignExports {
  private readonly fileList: ExportFileDefinition[] = [];
  private readonly partList: ExportAssetPart[] = [];
  private readonly attachmentList: ExportAttachmentsDefinition[] = [];
  private readonly referenceList: ExportReferencedAssets[] = [];
  private describer: ExportSystemAssetDescriber | null = null;
  private readonly exclusionList: ExportExclusion[] = [];
  private readonly hiddenList: ExportHiddenAssets[] = [];

  registerFile(file: ExportFileDefinition): void {
    if (this.fileList.some((existing) => existing.name === file.name)) {
      throw new Error(`Export file "${file.name}" is already registered`);
    }
    this.fileList.push(file);
  }

  registerAssetPart(part: ExportAssetPart): void {
    if (this.partList.some((existing) => existing.key === part.key)) {
      throw new Error(`Export asset part "${part.key}" is already registered`);
    }
    this.partList.push(part);
  }

  registerAttachments(definition: ExportAttachmentsDefinition): void {
    this.attachmentList.push(definition);
  }

  registerReferencedAssets(definition: ExportReferencedAssets): void {
    this.referenceList.push(definition);
  }

  describeSystemAssetsWith(describer: ExportSystemAssetDescriber): void {
    this.describer = describer;
  }

  registerHiddenAssets(definition: ExportHiddenAssets): void {
    this.hiddenList.push(definition);
  }

  hiddenAssets(): readonly ExportHiddenAssets[] {
    return this.hiddenList;
  }

  exclude(exclusion: ExportExclusion): void {
    this.exclusionList.push(exclusion);
  }

  files(): readonly ExportFileDefinition[] {
    return this.fileList;
  }

  assetParts(): readonly ExportAssetPart[] {
    return this.partList;
  }

  attachments(): readonly ExportAttachmentsDefinition[] {
    return this.attachmentList;
  }

  /** The global content among everything the exported content names. */
  async systemReferences(context: ExportContext, assetIds: readonly string[]): Promise<ExportSystemReference[]> {
    if (!this.describer || assetIds.length === 0) return [];

    const named = await Promise.all(this.referenceList.map((definition) => definition.of(context, assetIds)));
    const ids = [...new Set(named.flat())];

    return ids.length === 0 ? [] : this.describer(context, ids);
  }

  /** Describes the global content among these ids (others are left out). */
  describe(context: ExportContext, assetIds: readonly string[]): Promise<ExportSystemReference[]> {
    return !this.describer || assetIds.length === 0 ? Promise.resolve([]) : this.describer(context, assetIds);
  }

  /** Every table named by a file, a part or an exclusion, with who named it. */
  coveredTables(): Map<string, string[]> {
    const covered = new Map<string, string[]>();
    const add = (table: string, by: string) => covered.set(table, [...(covered.get(table) ?? []), by]);

    for (const file of this.fileList) for (const table of file.tables) add(table, `file ${file.name}`);
    for (const part of this.partList) for (const table of part.tables) add(table, `part ${part.key}`);
    for (const exclusion of this.exclusionList) for (const table of exclusion.tables) add(table, `excluded by ${exclusion.module}`);

    return covered;
  }
}

type CampaignTableColumns = { campaignId: PgColumn; deletedAt?: PgColumn; createdAt?: PgColumn; id?: PgColumn };

/**
 * The rows of a table that belong to the campaign (null: global rows), without soft-deleted ones,
 * oldest first (so parents tend to come before what hangs below them). `where` narrows them further.
 */
export async function campaignRows(
  db: AppDatabase,
  table: PgTable,
  campaignId: string | null,
  where?: SQL,
): Promise<ExportRecord[]> {
  const columns = getTableColumns(table) as unknown as CampaignTableColumns;
  const order = [columns.createdAt, columns.id].filter((column): column is PgColumn => Boolean(column));

  return (await db
    .select()
    .from(table)
    .where(and(campaignId === null ? isNull(columns.campaignId) : eq(columns.campaignId, campaignId), columns.deletedAt ? isNull(columns.deletedAt) : undefined, where))
    .orderBy(...order.map((column) => asc(column)))) as ExportRecord[];
}

/**
 * The usual file: every row of one table of the campaign (`campaignRows`), optionally narrowed
 * (`where`) and changed (`map`: clear what names accounts or players).
 */
export function tableFile(
  module: string,
  name: string,
  table: PgTable,
  options: {
    content?: boolean;
    where?: (context: ExportContext) => SQL | undefined;
    map?: (row: ExportRecord, context: ExportContext) => ExportRecord | null;
  } = {},
): ExportFileDefinition {
  return {
    module,
    name,
    tables: [getTableConfig(table).name],
    ...(options.content ? { content: true } : {}),
    async rows(context) {
      const rows = await campaignRows(context.db, table, context.campaignId, options.where?.(context));
      const kept = options.content
        ? rows.filter((row) => !context.hiddenAssetIds.has(row.assetId as string))
        : rows;

      return options.map
        ? kept.flatMap((row) => {
            const mapped = options.map?.(row, context);

            return mapped ? [mapped] : [];
          })
        : kept;
    },
  };
}

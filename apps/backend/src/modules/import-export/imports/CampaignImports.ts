import type { z } from "zod";

import type { Readable } from "node:stream";

import type { AppDatabase } from "#core/db/pool";
import { NotFoundError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";

/** A picture or file assigned to an entry in the file (`media` part of the export). */
export type ImportMediaAssignment = {
  mediaId: string;
  role: string;
  title: string | null;
  caption: string | null;
  altText: string | null;
  visibility: string;
  isPrimary: boolean;
  displayOrder: number;
};

/**
 * One record of a data file as the export wrote it: the row's own columns, its asset (`asset`:
 * name, summary, status …), tags by name, media assignments and, for content imported before, its
 * first origin. Values come from a file, so nothing about their types is trusted.
 */
export type ImportRecord = Record<string, unknown>;

/** Who writes and where: the person who confirmed the import, in the import's campaign. */
export type ImportWriter = { context: RequestContext & { actorId: string }; campaignId: string; db: AppDatabase };

/**
 * How a module's command names other content: every id goes through here, so ids of the file
 * become the ids the content has in the campaign (or an issue at `path` and nothing).
 */
export type ImportRefs = {
  /**
   * The id in the campaign of content an asset id of the file names: an entry of this import, or
   * content already there (same origin, else same kind and name), or global content of these
   * types. Null when none is found: the field is emptied and the check notes it.
   */
  asset(path: string, assetId: unknown, types: readonly string[]): string | null;
  /** The same for a list of asset ids; what isn't found is left out (and noted). */
  assets(path: string, assetIds: unknown, types: readonly string[]): string[];
  /** A row id of this file's content (a place's parent), through the asset of that row. */
  row(path: string, rowId: unknown): string | null;
  /** A record of another data file of the import that belongs to this one (a stat block). */
  related(file: string, match: (record: ImportRecord) => boolean): ImportRecord | undefined;
};

/**
 * One kind of content an import can bring (a data file of the export format). The module turns a
 * record into the command of its own create use case and writes through its use cases, so rights,
 * rules, references and history are those of every other write.
 */
export type ImportTypeDefinition<Command = unknown> = {
  module: string;
  /** The data file the entries come from, which is also the import's kind (`locations` …). */
  file: string;
  assetType: string;
  /** The module's create command; what it refuses makes the entry `INVALID` (with the field). */
  schema: z.ZodType<Command>;
  toCommand(record: ImportRecord, refs: ImportRefs): unknown;
  /** Creates the entry; answers the new asset's and row's ids. */
  create(writer: ImportWriter, command: Command): Promise<{ assetId: string; id: string }>;
  /** Changes existing content to the command's values (overwriting) at its current versions. */
  update(writer: ImportWriter, assetId: string, command: Command): Promise<void>;
  /** Row ids of existing content by asset id, for references to rows (`refs.row`). */
  rowIdsOf?(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>>;
  /** The record of the downloadable template: one entry with every field the import reads. */
  example: ImportRecord;
};

/** Content of the campaign (or global) as the import looks it up. */
type ImportedAsset = { id: string; campaignId: string | null; assetType: string; title: string; scope: string };

/**
 * What an import needs of the modules above it (which depend on import-export, so they hand it
 * over at their `register`): the content kernel, tags, media. Read only while an import runs.
 */
type ImportParts = {
  content: {
    findMany(assetIds: readonly string[], db: AppDatabase): Promise<Map<string, ImportedAsset>>;
    /** Non-deleted content of these kinds with one of these names (ignoring case), oldest first. */
    listByNames(db: AppDatabase, campaignId: string, assetTypes: readonly string[], names: readonly string[]): Promise<ImportedAsset[]>;
    /** Refuses unless the context may write the campaign's content. */
    assertCanWrite(context: RequestContext, campaignId: string, db: AppDatabase): Promise<void>;
  };
  tags: {
    assignByNames(scope: ActionScope, params: { campaignId: string; assetId: string; names: readonly string[] }): Promise<void>;
  };
  media: {
    /** 413 when files of these sizes don't fit the campaign's or its owner's space. */
    assertRoomFor(params: { campaignId: string; viewer: Pick<RequestContext, "actorId" | "systemRole">; totalBytes: number }): Promise<void>;
    /** Stores a file of the import as a media file of the campaign; answers its id. */
    store(params: {
      campaignId: string;
      viewer: Pick<RequestContext, "actorId" | "systemRole"> & { actorId: string };
      file: {
        originalName: string;
        mimeType: string;
        sizeBytes: number;
        title: string | null;
        altText: string | null;
        durationSeconds: number | null;
        open: () => Promise<Readable>;
      };
    }): Promise<string>;
    /** Assigns a stored file to content as the file showed it; false when the assignment isn't valid. */
    attach(scope: ActionScope, params: { campaignId: string; assetId: string; assignment: ImportMediaAssignment }): Promise<boolean>;
  };
};

/**
 * The kinds of content an import can bring, each registered once by its module (at the end of
 * its `register`, like its export parts).
 */
export class CampaignImports {
  private readonly typeList: ImportTypeDefinition[] = [];
  private readonly provided: Partial<ImportParts> = {};

  /** For the content kernel, tags and media: their part of every import. */
  provide(parts: Partial<ImportParts>): void {
    Object.assign(this.provided, parts);
  }

  parts(): ImportParts {
    const { content, tags, media } = this.provided;

    if (!content || !tags || !media) throw new Error("Imports need the assets, tags and media modules");
    return { content, tags, media };
  }

  registerType<Command>(definition: ImportTypeDefinition<Command>): void {
    if (this.typeList.some((existing) => existing.file === definition.file)) {
      throw new Error(`Import type "${definition.file}" is already registered`);
    }
    this.typeList.push(definition as unknown as ImportTypeDefinition);
  }

  types(): readonly ImportTypeDefinition[] {
    return this.typeList;
  }

  find(file: string): ImportTypeDefinition | undefined {
    return this.typeList.find((definition) => definition.file === file);
  }
}

/** The asset part of a record: name, summary and status as a create command takes them. */
export function assetFieldsOf(record: ImportRecord): { name: unknown; summary: unknown; status: unknown } {
  const asset = (record.asset ?? {}) as Record<string, unknown>;

  return {
    name: asset.title,
    summary: asset.summary ?? undefined,
    // Archived content comes back as a draft: it is new here, nobody chose to archive it.
    status: asset.status === "ACTIVE" ? "ACTIVE" : "DRAFT",
  };
}

/** A value of the file that is meant to be text, or undefined (the command's default). */
export function textOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** The entries of a list in the file, or none when it isn't a list. */
export function listOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null) : [];
}

/**
 * The rows of a list in the file whose `field` names content, with the content's id in the
 * campaign; rows naming content that isn't found are left out (and noted at their path).
 */
export function rowsNaming(
  refs: ImportRefs,
  path: string,
  rows: unknown,
  field: string,
  types: readonly string[],
): Record<string, unknown>[] {
  return listOf(rows).flatMap((row, index) => {
    const id = refs.asset(`${path}.${index}.${field}`, row[field], types);

    return id ? [{ ...row, [field]: id }] : [];
  });
}

/**
 * The import of content written through the content kit: created with the module's create use
 * case; overwriting looks the content up by its asset and sends every field with its current
 * versions to the module's update (`update` gets the command without `status`: an import never
 * changes whether content is a draft).
 */
export function contentImportType<Command extends { status?: unknown }, Found extends { asset: { version: number } }>(definition: {
  module: string;
  file: string;
  assetType: string;
  schema: z.ZodType<Command>;
  toCommand(record: ImportRecord, refs: ImportRefs): unknown;
  example: ImportRecord;
  create: { execute(context: RequestContext, input: { campaignId: string; command: Command }): Promise<{ assetId: string; id: string }> };
  find(db: AppDatabase, assetId: string): Promise<Found | undefined>;
  update(writer: ImportWriter, found: Found, fields: Omit<Command, "status">): Promise<unknown>;
  rowIdsOf?(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>>;
}): ImportTypeDefinition<Command> {
  const { create, find, update, ...rest } = definition;

  return {
    ...rest,
    async create(writer, command) {
      const created = await create.execute(writer.context, { campaignId: writer.campaignId, command });

      return { assetId: created.assetId, id: created.id };
    },
    async update(writer, assetId, command) {
      const found = await find(writer.db, assetId);

      // Gone since the check: nothing left to overwrite.
      if (!found) throw new ImportTargetGoneError();
      const fields: Omit<Command, "status"> & { status?: unknown } = { ...command };

      delete fields.status;
      await update(writer, found, fields);
    },
  };
}

/** The content a duplicate matched was deleted between the check and the writing. */
class ImportTargetGoneError extends NotFoundError {
  constructor() {
    super("The content to overwrite is gone", { reason: "importTargetGone" });
  }
}

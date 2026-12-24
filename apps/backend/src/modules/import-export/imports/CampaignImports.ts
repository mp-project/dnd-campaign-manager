import type { z } from "zod";

import type { Readable } from "node:stream";

import { nextFreeCode } from "#core/content/freeCode";
import type { ContentLanguage } from "#core/content/language";
import type { ContentLicense } from "#core/content/license";
import type { ContentTranslations } from "#core/content/translations";
import type { AppDatabase } from "#core/db/pool";
import { NotFoundError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ImportIssue } from "#src/modules/import-export/domain/CampaignImport";
import { grantedContentOf } from "#core/rules/contracts";

/** A picture or file assigned to an entry in the file (`media` part of the export). */
export type ImportMediaAssignment = {
  mediaId: string;
  role: string;
  title: string | null;
  caption: string | null;
  altText: string | null;
  language?: ContentLanguage | null;
  translations?: Record<string, unknown>;
  /** The part of the picture to show; missing in files written before it existed. */
  crop?: { x: number; y: number; width: number } | null;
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
export type ImportWriter = {
  context: RequestContext & { actorId: string };
  campaignId: string;
  db: AppDatabase;
  /** Rule content is created released to the players (the official package). */
  release?: boolean;
  /**
   * Into a library: the rulesets new rule content names (the ruleset of the campaign the file
   * came from, else the library's); campaign content always uses the campaign's own.
   */
  rulesetIds?: readonly string[] | undefined;
};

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
  /**
   * A row id of another data file (a scene's storyline): the row written for it while a whole
   * campaign is built, else null (and noted at `path`).
   */
  rowIn(file: string, path: string, rowId: unknown): string | null;
  /** Whether a value is an id: an export's, or the one a hand-written entry of the file has. */
  names(value: unknown): value is string;
  /** Notes that the field names content the kind's rules refuse there; the caller leaves it empty. */
  misfit(path: string): void;
  /** A record of a data file of the import that belongs to this one (a stat block, a place's parent). */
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
  /**
   * Creates the entry (`record`: what the file holds beyond the command); answers the new asset's
   * and row's ids, and what of the entry it had to leave out (`issues`).
   */
  create(writer: ImportWriter, command: Command, record: ImportRecord): Promise<{ assetId: string; id: string; issues?: ImportIssue[] }>;
  /** Changes existing content to the command's values (overwriting) at its current versions. */
  update(writer: ImportWriter, assetId: string, command: Command): Promise<void>;
  /** Row ids of existing content by asset id, for references to rows (`refs.row`). */
  rowIdsOf?(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>>;
  /** The record of the downloadable template: one entry with every field the import reads. */
  example: ImportRecord;
  /** Only part of a whole campaign (needs other kinds of the same export): no import of its own. */
  campaignOnly?: boolean;
  /** The record's own fields where they differ from the create command's, for the import guide. */
  recordSchema?: z.ZodType;
};

/** A field naming content of these types (none: of any), or a row of a data file by its `id`. */
type ImportReference = { path: string; names: "ASSET"; types: readonly string[] } | { path: string; names: "ROW"; file: string };

/** How a part of a whole campaign names what was built before it. */
export type CampaignPartRefs = {
  /** The asset in the new campaign for an asset id of the export (or global content); else null. */
  asset(assetId: unknown): string | null;
  /** The row written for a row id of a data file (a place, a scene, a flag); else null. */
  row(file: string, rowId: unknown): string | null;
  /** The record of a data file with this row id. */
  record(file: string, rowId: unknown): ImportRecord | undefined;
  /** The name the export gives the content of an asset id. */
  nameOf(assetId: unknown): string | null;
  /**
   * Notes the row a part wrote for a row of its file, for parts and kinds written later; it also
   * counts as written (`written`) when the file is the part's own.
   */
  remember(file: string, rowId: unknown, newRowId: string): Promise<void>;
  /**
   * Notes a record of the part's file as written (by its row id): a run going on after one that was
   * cut off doesn't write it again. Parts writing record by record call it after each; a part
   * writing all its records at once needs nothing (the run notes the part when it is through).
   */
  written(rowId: unknown): Promise<void>;
  /**
   * Whether this import created the asset (an asset id of the export): a part brought into an
   * existing campaign leaves what joins two pieces of content it already had to the campaign.
   */
  created(assetId: unknown): boolean;
};

/**
 * Rows of a whole campaign that aren't content of their own (story flags, links, places on maps):
 * written through the module's use cases once what they name is there. Only part of a whole campaign.
 */
export type CampaignPartDefinition = {
  module: string;
  file: string;
  /** What a record holds, for the import guide; `write` judges the records itself. */
  schema: z.ZodType;
  /** The fields naming content (its asset) or a row of another data file, for the import guide. */
  references: readonly ImportReference[];
  /**
   * Writes the records; a record that can't be written is counted, not thrown. `refused` names such
   * records with their error, so the result lists them like entries.
   */
  write(
    writer: ImportWriter,
    records: readonly ImportRecord[],
    refs: CampaignPartRefs,
  ): Promise<{ written: number; failed: number; refused?: { name: string; error: unknown }[] }>;
};


/** Global content a file names, as the export describes it (manifest `systemReferences`). */
export type SystemReference = {
  assetId: string;
  assetType: string;
  slug: string;
  family: string | null;
  /** Its name when the file was written (an export's manifest names it). */
  title?: string;
};

type ImportedAsset = { id: string; campaignId: string | null; assetType: string; title: string; scope: string; status: string };

/**
 * What an import needs of the modules above it (which depend on import-export, so they hand it
 * over at their `register`): the content kernel, tags, media. Read only while an import runs.
 */
type ImportParts = {
  content: {
    findMany(assetIds: readonly string[], db: AppDatabase): Promise<Map<string, ImportedAsset>>;
    /** Non-deleted content of these kinds with one of these names (ignoring case), oldest first. */
    listByNames(db: AppDatabase, campaignId: string, assetTypes: readonly string[], names: readonly string[]): Promise<ImportedAsset[]>;
    /** Global content fitting the campaign's ruleset for global content another campaign named, by that id. */
    findSystemCounterparts(
      db: AppDatabase,
      campaignId: string,
      named: readonly SystemReference[],
    ): Promise<Map<string, string>>;
    /** Ids of the official package of a ruleset: its workbench's active rule content and monsters, else the global rule content fitting it. */
    listOfficialContent(db: AppDatabase, rulesetId: string, workbenchId: string | null): Promise<string[]>;
    /** The ids among these the context reads (`READ`). */
    readableAmong(context: RequestContext, assetIds: readonly string[], db: AppDatabase): Promise<Set<string>>;
    /** Sets the licence of content the import wrote. */
    updateLicense(scope: ActionScope, params: { campaignId: string; assetId: string; license: ContentLicense | null }): Promise<void>;
    /** Sets the language of content the import wrote. */
    updateLanguage(scope: ActionScope, params: { campaignId: string; assetId: string; language: ContentLanguage | null }): Promise<void>;
    /** Makes these the translations of content the import wrote; languages left out end. */
    updateTranslations(scope: ActionScope, params: { campaignId: string; assetId: string; translations: ContentTranslations }): Promise<void>;
    /** Refuses unless the context may write the campaign's content. */
    assertCanWrite(context: RequestContext, campaignId: string, db: AppDatabase): Promise<void>;
  };
  tags: {
    assignByNames(scope: ActionScope, params: { campaignId: string; assetId: string; names: readonly string[] }): Promise<void>;
  };
  media: {
    /** What `attach` takes of an assignment; the import guide describes it from here. */
    assignmentSchema: z.ZodType;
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
    /** The campaign's stored file holding these bytes, if it has one. */
    findStored(params: { campaignId: string; sha256: string; mimeType: string }): Promise<string | null>;
    /** The pictures and files assigned to content. */
    assignmentsOf(db: AppDatabase, assetId: string): Promise<(ImportMediaAssignment & { id: string })[]>;
    /** Ends an assignment of content; the file stays. */
    detach(scope: ActionScope, params: { campaignId: string; assetId: string; assignmentId: string }): Promise<void>;
    /** The shared (global) files among these ids, which content refers to as they are. */
    sharedAmong(mediaIds: readonly string[]): Promise<Set<string>>;
    /**
     * Freezes delivered files of a campaign as shared files (an official version's pictures and
     * music); answers each one's shared file as `media-files` names it.
     */
    freezeShared(params: { campaignId: string; mediaIds: readonly string[]; actorId: string }): Promise<Map<string, ImportRecord>>;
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
  private readonly partList: CampaignPartDefinition[] = [];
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

  /** Rows of a whole campaign without content of their own (flags, links, map positions). */
  registerCampaignPart(definition: CampaignPartDefinition): void {
    if (this.partList.some((existing) => existing.file === definition.file) || this.find(definition.file)) {
      throw new Error(`Import of "${definition.file}" is already registered`);
    }
    this.partList.push(definition);
  }

  campaignParts(): readonly CampaignPartDefinition[] {
    return this.partList;
  }

  /** Every kind, those only part of a whole campaign included. */
  types(): readonly ImportTypeDefinition[] {
    return this.typeList;
  }

  /** The kinds an import of its own can bring. */
  ownTypes(): readonly ImportTypeDefinition[] {
    return this.typeList.filter((definition) => !definition.campaignOnly);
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
  recordSchema?: z.ZodType;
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

/** Asset fields a rule record carries in `asset`, never among its own fields. */
const ASSET_COMMAND_FIELDS = new Set(["name", "summary", "status", "releasedToPlayers", "sourceReference", "rulesetPolicy", "rulesetIds", "assetFamilyId"]);

/** Content kinds an `assetId` inside a rule definition may name (prerequisites, choice options). */
export const RULE_ASSET_TYPES = ["CLASS", "SUBCLASS", "SPECIES", "SPECIES_VARIANT", "FEAT", "SPELL", "SPELL_LIST", "ITEM", "BACKGROUND", "FEATURE"] as const;

const DROP = Symbol("drop");

/**
 * The fixed value of a parameter binding (feats, classes, species): any value, an asset id when the
 * parameter names content. Only an export's id or that of an entry of the file is taken as one.
 */
const STATIC_BINDING_KEY = "staticValue";

/** The longest code of rule content (every rule table's `code`). */
const RULE_CODE_MAX_LENGTH = 100;

/**
 * A value of a rule definition with every id under one of the `ids` keys remapped: a list of ids
 * keeps the ones found, a single id that isn't found takes the list entry holding it along (a grant,
 * an option, a condition, an effect granting content), or becomes null outside a list.
 */
function remapIds(refs: ImportRefs, path: string, value: unknown, ids: Readonly<Record<string, readonly string[]>>): unknown {
  const at = (key: string | number) => (path ? `${path}.${key}` : String(key));

  if (Array.isArray(value)) {
    return value.flatMap((item, index) => {
      const remapped = remapIds(refs, at(index), item, ids);

      return remapped === DROP ? [] : [remapped];
    });
  }
  if (typeof value !== "object" || value === null) return value;
  const result: Record<string, unknown> = {};

  const granted = grantedContentOf(value as { type: string });

  for (const [key, item] of Object.entries(value)) {
    const types = granted && key === "value" ? granted.assetTypes : ids[key];

    if (key === STATIC_BINDING_KEY && refs.names(item)) {
      // A feature's parameter bound to fixed content (`ASSET_REF`): the content it names moves too.
      const found = refs.asset(at(key), item, RULE_ASSET_TYPES);

      if (found === null) return DROP;
      result[key] = found;
    } else if (types && Array.isArray(item)) {
      result[key] = refs.assets(at(key), item, types);
    } else if (types && typeof item === "string") {
      const found = refs.asset(at(key), item, types);

      if (found === null) return DROP;
      result[key] = found;
    } else {
      const remapped = remapIds(refs, at(key), item, ids);

      if (remapped === DROP && key === "payload") return DROP;
      result[key] = remapped === DROP ? null : remapped;
    }
  }

  return result;
}

/**
 * A kind of rule content (items, spells, feats, backgrounds): the record's own fields the module's
 * create schema takes (`fields`), ids remapped under the `ids` keys, the asset part from `asset`.
 * Never released: what players see is the game master's choice here. A copy (or code taken)
 * gets the next free code; overwriting keeps the code the content has.
 */
export function ruleImportType<Command extends { status?: unknown; code?: unknown }, Found extends { asset: { version: number } }>(definition: {
  module: string;
  file: string;
  assetType: string;
  schema: z.ZodType<Command>;
  example: ImportRecord;
  fields(record: ImportRecord): readonly string[];
  ids: Readonly<Record<string, readonly string[]>>;
  takenCodes(db: AppDatabase, campaignId: string, base: string): Promise<string[]>;
  create: { execute(context: RequestContext, input: { campaignId: string; command: Command }): Promise<{ assetId: string; id: string }> };
  find(db: AppDatabase, assetId: string): Promise<Found | undefined>;
  update(writer: ImportWriter, found: Found, fields: Omit<Command, "status" | "code">): Promise<unknown>;
  rowIdsOf?(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>>;
}): ImportTypeDefinition<Command> {
  const { fields, ids, takenCodes, create, update, ...rest } = definition;
  const type = contentImportType<Command, Found>({
    ...rest,
    toCommand(record, refs) {
      const command: Record<string, unknown> = { ...assetFieldsOf(record) };

      for (const key of fields(record)) {
        if (ASSET_COMMAND_FIELDS.has(key) || !(key in record)) continue;
        // Through its parent, so a field that is itself an id (or a list of ids) is remapped too.
        const remapped = remapIds(refs, "", { [key]: record[key] }, ids);

        command[key] = remapped === DROP ? null : (remapped as Record<string, unknown>)[key];
      }

      return command;
    },
    create,
    update(writer, found, fieldsWithoutStatus) {
      const changed: Record<string, unknown> = { ...fieldsWithoutStatus };

      delete changed.code;

      return update(writer, found, changed as Omit<Command, "status" | "code">);
    },
  });

  return {
    ...type,
    async create(writer, command, record) {
      const code = command.code;
      const free = typeof code === "string" ? nextFreeCode(code, await takenCodes(writer.db, writer.campaignId, code), RULE_CODE_MAX_LENGTH) : code;

      return type.create(
        writer,
        {
          ...command,
          code: free,
          ...(writer.release ? { releasedToPlayers: true } : {}),
          ...(writer.rulesetIds?.length ? { rulesetPolicy: "RESTRICTED", rulesetIds: [...writer.rulesetIds] } : {}),
        },
        record,
      );
    },
  };
}

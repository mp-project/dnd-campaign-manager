import { z } from "zod";

import { ContentLanguageSchema } from "#core/content/language";
import { ContentLicenseSchema } from "#core/content/license";
import type { CampaignImports, ImportRecord, ImportRefs, ImportTypeDefinition } from "#src/modules/import-export/imports/CampaignImports";
import { CAMPAIGN_ORDER } from "#src/modules/import-export/imports/CampaignImportRunner";
import { EXAMPLE_ADVENTURE } from "#src/modules/import-export/imports/exampleAdventure";
import { EXAMPLE_CAMPAIGN } from "#src/modules/import-export/imports/exampleCampaign";
import { IMPORT_FORMAT, IMPORT_FORMAT_VERSION } from "#src/modules/import-export/imports/ImportArchive";

type JsonSchema = Record<string, unknown>;

/** A field of a record that names other content: by its asset (`ASSET`, no types: any) or a row of the same file, or of `file` (`ROW`). */
type GuideReference = { path: string; names: "ASSET" | "ROW"; types: string[]; file?: string };

/** One kind an import of its own can bring, described for people and for an AI writing records. */
type ImportGuideKind = {
  contentType: string;
  assetType: string;
  /** JSON Schema of one record of the kind's data file. */
  schema: JsonSchema;
  references: GuideReference[];
  /** The kind's records of the example adventure. */
  example: ImportRecord[];
};

/** Pictures and files: only a ZIP file holds them, each described once and named by the entries. */
type ImportGuideMedia = {
  /** The data file describing them, `data/<dataFile>.json` in the ZIP file. */
  dataFile: string;
  /** JSON Schema of one of its records. */
  schema: JsonSchema;
  /** A picture and its place at an entry. */
  example: { file: ImportRecord; assignment: ImportRecord };
};

/** A data file only a whole campaign brings: content (`assetType`) or rows joining content. */
type ImportGuideCampaignFile = Omit<ImportGuideKind, "assetType"> & { assetType: string | null };

type ImportGuide = {
  format: string;
  formatVersion: number;
  kinds: ImportGuideKind[];
  media: ImportGuideMedia;
  /** The example adventure as one import file of every kind. */
  example: { format: string; formatVersion: number; files: Record<string, ImportRecord[]> };
  /** A whole campaign: the files it has beyond the kinds, the order they are written in, and a complete example. */
  campaign: {
    order: string[];
    files: ImportGuideCampaignFile[];
    example: { manifest: ImportRecord; files: Record<string, ImportRecord[]> };
  };
};

/** The ids of the example campaign's entries, by which its answers name content. */
const EXAMPLE_IDS = new Set(Object.values(EXAMPLE_CAMPAIGN.files).flatMap((records) => records.flatMap((record) => (record.asset && typeof record.id === "string" ? [record.id] : []))));

/** Asset fields of a create command: a record carries them in `asset`, never among its own fields. */
const ASSET_FIELDS = ["name", "summary", "status", "releasedToPlayers", "sourceReference", "rulesetPolicy", "rulesetIds", "assetFamilyId"];

/** A part used more than once stays a definition when writing it out again would repeat this much (as JSON). */
const SHARED_MIN_LENGTH = 300;

/** An id field: `x-reference` marks it for the guide's readers (JSON Schema ignores unknown keywords). */
const ID_SCHEMA = {
  type: "string",
  "x-reference": true,
  description: "The `id` of an entry of the file (any kind), or the id of content the campaign already has",
};

/** The export's file naming the campaign's files (`registerMediaExports`). */
const MEDIA_DATA_FILE = "media-files";

const MEDIA_FILE_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    id: { type: "string", minLength: 1, maxLength: 100, description: "Your own id of the file, unique among the files; `media[].mediaId` of the entries names it" },
    file: { type: "string", pattern: "^media/", description: "Where the file lies in the ZIP file, written exactly like there (e.g. `media/town-silverport.png`)" },
    mimeType: { type: "string", description: "The file's real type, e.g. `image/png`, `image/jpeg`, `image/webp`, `image/gif`, `audio/mpeg`" },
    originalName: { type: "string", maxLength: 255, description: "The name shown for it; left out, the name in `file`" },
    title: { anyOf: [{ type: "string", maxLength: 160 }, { type: "null" }] },
    altText: { anyOf: [{ type: "string", maxLength: 500 }, { type: "null" }], description: "Describes the picture; needed for pictures players see" },
    durationSeconds: { anyOf: [{ type: "number" }, { type: "null" }], description: "Playing time, for audio and video only" },
  },
  required: ["id", "file", "mimeType"],
};

/** What an assignment's fields mean; their values come from the media module's schema. */
const ASSIGNMENT_DESCRIPTIONS: Record<string, string> = {
  mediaId: "The `id` of a record of `data/media-files.json`",
  role: "What the file is for the entry: `COVER` its picture (one), `MAP` a place's map, `BATTLEMAP` an encounter's battle map, `GALLERY` further pictures",
  altText: "Describes the picture; left out, the file's own `altText`",
  language: "Only for this language; null for every language",
  crop: "The square part to show: left edge, top edge and side as shares (`x` and `width` of the picture's width, `y` of its height); null shows the whole picture",
  visibility: "`WITH_ASSET`: players see the file once they see the entry; `GM_ONLY` (also when left out): only the game master and editors",
};

const MEDIA_EXAMPLE: ImportGuideMedia["example"] = {
  file: { id: "bild-1", file: "media/bild-1.png", mimeType: "image/png", title: null, altText: "Beispielbild" },
  assignment: { mediaId: "bild-1", role: "COVER", visibility: "WITH_ASSET", crop: null },
};

const RECORD_FIELDS: Record<string, JsonSchema> = {
  id: {
    type: "string",
    minLength: 1,
    maxLength: 100,
    description: "Your own id of the entry, unique in the file (e.g. `ort-silberhafen`); other entries name it by this id",
  },
  asset: {
    type: "object",
    properties: {
      title: { type: "string", minLength: 1, maxLength: 200, description: "The name" },
      summary: { anyOf: [{ type: "string", minLength: 1, maxLength: 500 }, { type: "null" }], description: "One sentence shown in lists" },
      status: { type: "string", enum: ["ACTIVE", "DRAFT"], default: "ACTIVE" },
      license: {
        anyOf: [
          {
            type: "object",
            properties: {
              code: { type: "string", enum: ContentLicenseSchema.shape.code.options },
              attribution: { anyOf: [{ type: "string", minLength: 1, maxLength: 1000 }, { type: "null" }] },
            },
            required: ["code", "attribution"],
            additionalProperties: false,
          },
          { type: "null" },
        ],
        description:
          "The licence the text is under, only for content taken from elsewhere; `attribution` names the author (null for SRD_5_1 and SRD_5_2_1, whose text is prescribed)",
      },
      language: {
        anyOf: [{ type: "string", enum: ContentLanguageSchema.options }, { type: "null" }],
        description: "The language the texts are in",
      },
      translations: {
        type: "object",
        properties: Object.fromEntries(
          ContentLanguageSchema.options.map((language) => [
            language,
            {
              type: "object",
              properties: {
                title: { anyOf: [{ type: "string", minLength: 1, maxLength: 200 }, { type: "null" }] },
                summary: { anyOf: [{ type: "string", maxLength: 500 }, { type: "null" }] },
                texts: {
                  type: "object",
                  additionalProperties: { type: "string", minLength: 1 },
                  description:
                    "Each text by where it lies in the record: field names joined by `/`, list elements as `key:<key>` (else `id:`, `code:`, `level:`, or `#<index>`), e.g. `description`, `sections/key:rules/title`",
                },
              },
              required: ["title", "summary", "texts"],
              additionalProperties: false,
            },
          ]),
        ),
        additionalProperties: false,
        description: "The texts in other languages than `language`; what a translation leaves out is shown in the original. Values and links are never translated",
      },
    },
    required: ["title"],
    additionalProperties: false,
  },
  tags: { type: "array", items: { type: "string", minLength: 1, maxLength: 60 }, description: "Tags by name; missing ones are created" },
};

/**
 * What an import file may hold, derived from the modules' create schemas and the example adventure,
 * so it changes with them: written into the frontend by `npm run api:types`.
 */
export function importGuideOf(imports: CampaignImports): ImportGuide {
  const media = mediaField(imports.parts().media.assignmentSchema);
  const kinds = imports.ownTypes().map((definition): ImportGuideKind => ({
    contentType: definition.file,
    assetType: definition.assetType,
    schema: recordSchemaOf(definition, media),
    references: referencesOf(definition),
    example: EXAMPLE_ADVENTURE.files[definition.file] ?? [],
  }));

  return {
    format: IMPORT_FORMAT,
    formatVersion: IMPORT_FORMAT_VERSION,
    kinds,
    media: { dataFile: MEDIA_DATA_FILE, schema: MEDIA_FILE_SCHEMA, example: MEDIA_EXAMPLE },
    example: { format: IMPORT_FORMAT, formatVersion: IMPORT_FORMAT_VERSION, files: EXAMPLE_ADVENTURE.files },
    campaign: campaignGuideOf(imports, media),
  };
}

/** The files only a whole campaign brings, in the order they are written, and the example campaign. */
function campaignGuideOf(imports: CampaignImports, media: JsonSchema): ImportGuide["campaign"] {
  const order: readonly string[] = CAMPAIGN_ORDER;
  const { manifest, files: records } = EXAMPLE_CAMPAIGN;
  const content = imports
    .types()
    .filter((definition) => definition.campaignOnly)
    .map((definition): ImportGuideCampaignFile => ({
      contentType: definition.file,
      assetType: definition.assetType,
      schema: recordSchemaOf(definition, media),
      references: referencesOf(definition, records[definition.file]),
      example: records[definition.file] ?? [],
    }));
  const parts = imports.campaignParts().map((part): ImportGuideCampaignFile => ({
    contentType: part.file,
    assetType: null,
    schema: plainSchemaOf(part.schema),
    references: part.references.map((reference) =>
      reference.names === "ROW" ? { ...reference, types: [] } : { ...reference, types: [...reference.types] },
    ),
    example: records[part.file] ?? [],
  }));

  return {
    order: [...order],
    files: [...content, ...parts].sort((first, second) => order.indexOf(first.contentType) - order.indexOf(second.contentType)),
    example: { manifest: { format: IMPORT_FORMAT, formatVersion: IMPORT_FORMAT_VERSION, ...manifest }, files: records },
  };
}

/** The `media` field of a record: the pictures and files of an entry, as the media module takes them. */
function mediaField(assignment: z.ZodType): JsonSchema {
  const item = z.toJSONSchema(assignment, { io: "input", unrepresentable: "any", reused: "inline" }) as JsonSchema;
  const properties = Object.fromEntries(
    Object.entries(item.properties as Record<string, JsonSchema>).map(([name, schema]) => [
      name,
      {
        ...(name === "mediaId" ? { type: "string", minLength: 1, maxLength: 100 } : schema),
        ...(ASSIGNMENT_DESCRIPTIONS[name] ? { description: ASSIGNMENT_DESCRIPTIONS[name] } : {}),
      },
    ]),
  );

  return {
    type: "array",
    items: { type: item.type, properties, required: item.required, additionalProperties: item.additionalProperties },
    description: "Pictures and files of the entry. Only in a ZIP file, which holds the files themselves; a JSON file brings none",
  };
}

/** The JSON Schema of one record: the create command, asset fields in `asset`, ids as text. */
function recordSchemaOf(definition: ImportTypeDefinition, media: JsonSchema): JsonSchema {
  return plainSchemaOf(definition.recordSchema ?? definition.schema, (root) => withRecordFields(root, media));
}

/** A JSON Schema with ids as text and only the definitions worth keeping apart; `shape` changes its root. */
function plainSchemaOf(schema: z.ZodType, shape: (root: JsonSchema) => JsonSchema = (root) => root): JsonSchema {
  const raw = z.toJSONSchema(schema, { io: "input", unrepresentable: "any", reused: "ref" }) as JsonSchema;
  const defs = (raw.$defs ?? {}) as Record<string, JsonSchema>;
  const kept = sharedDefinitions(raw, defs);
  const rename = new Map([...kept].map((name, index) => [name, `shared${index + 1}`]));
  const resolve = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(resolve);
    if (typeof node !== "object" || node === null) return node;
    const object = node as JsonSchema;

    if (typeof object.$ref === "string") {
      const name = object.$ref.replace("#/$defs/", "");
      const renamed = rename.get(name);

      if (renamed) return { ...(object.description ? { description: object.description } : {}), $ref: `#/$defs/${renamed}` };
      return { ...(resolve(defs[name]) as JsonSchema), ...(object.description ? { description: object.description } : {}) };
    }
    if (object.format === "uuid") return { ...ID_SCHEMA, ...(object.description ? { description: object.description } : {}) };

    return Object.fromEntries(Object.entries(object).filter(([key]) => key !== "$defs" && key !== "$schema").map(([key, value]) => [key, resolve(value)]));
  };
  const root = shape(resolve(raw) as JsonSchema);
  const shared = Object.fromEntries([...kept].map((name) => [rename.get(name) as string, resolve(defs[name])]));

  return { $schema: raw.$schema, ...root, ...(kept.size > 0 ? { $defs: shared } : {}) };
}

/** Definitions worth keeping apart: repeated a lot when written out, or recursive. */
function sharedDefinitions(root: JsonSchema, defs: Record<string, JsonSchema>): Set<string> {
  const uses = new Map<string, number>();
  const count = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(count);
      return;
    }
    if (typeof node !== "object" || node === null) return;
    const object = node as JsonSchema;

    if (typeof object.$ref === "string") {
      const name = object.$ref.replace("#/$defs/", "");

      uses.set(name, (uses.get(name) ?? 0) + 1);
    }
    for (const [key, value] of Object.entries(object)) if (key !== "$defs") count(value);
  };

  count(root);
  for (const definition of Object.values(defs)) count(definition);

  const shared = Object.keys(defs).filter((name) => {
    const definition = defs[name] as JsonSchema;

    // Kept apart where writing it out at every use would repeat much.
    return ((uses.get(name) ?? 0) - 1) * JSON.stringify(definition).length >= SHARED_MIN_LENGTH && definition.format !== "uuid" && !definition.$ref;
  });

  return new Set([...shared, ...recursiveDefinitions(defs)]);
}

/** Definitions that reach themselves (a tree of conditions): they can't be written out in place. */
function recursiveDefinitions(defs: Record<string, JsonSchema>): string[] {
  const refsOf = (node: unknown, into: Set<string>): Set<string> => {
    if (Array.isArray(node)) node.forEach((item) => refsOf(item, into));
    else if (typeof node === "object" && node !== null) {
      const object = node as JsonSchema;

      if (typeof object.$ref === "string") into.add(object.$ref.replace("#/$defs/", ""));
      for (const value of Object.values(object)) refsOf(value, into);
    }
    return into;
  };
  const edges = new Map(Object.keys(defs).map((name) => [name, refsOf(defs[name], new Set())]));
  const reaches = (from: string, target: string, seen: Set<string>): boolean =>
    [...(edges.get(from) ?? [])].some((next) => next === target || (!seen.has(next) && (seen.add(next), reaches(next, target, seen))));

  return Object.keys(defs).filter((name) => !defs[name]?.$ref && reaches(name, name, new Set()));
}

/** The record's own fields in place of the command's asset fields, in every alternative of a union. */
function withRecordFields(schema: JsonSchema, media: JsonSchema): JsonSchema {
  for (const key of ["oneOf", "anyOf"] as const) {
    if (Array.isArray(schema[key])) return { ...schema, [key]: (schema[key] as JsonSchema[]).map((option) => withRecordFields(option, media)) };
  }
  if (schema.type !== "object" || typeof schema.properties !== "object") return schema;
  const properties = Object.fromEntries(Object.entries(schema.properties as JsonSchema).filter(([key]) => !ASSET_FIELDS.includes(key)));
  const required = Array.isArray(schema.required) ? (schema.required as string[]).filter((key) => !ASSET_FIELDS.includes(key)) : [];

  return { ...schema, properties: { ...RECORD_FIELDS, media, ...properties }, required: ["id", "asset", ...required] };
}

/** The fields of the kind's example records that name content, found by reading them with recording refs. */
function referencesOf(definition: ImportTypeDefinition, records = EXAMPLE_ADVENTURE.files[definition.file] ?? []): GuideReference[] {
  const found = new Map<string, GuideReference>();
  const note = (path: string, names: GuideReference["names"], types: readonly string[], file?: string) => {
    const general = path.replace(/\.\d+(?=\.|$)/g, "[]");
    const known = found.get(general);

    found.set(general, { path: general, names, types: [...new Set([...(known?.types ?? []), ...types])], ...(file ? { file } : {}) });
  };
  const refs: ImportRefs = {
    asset: (path, id, types) => {
      if (id != null) note(path, "ASSET", types);
      return typeof id === "string" ? id : null;
    },
    assets: (path, ids, types) => {
      const list = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];

      list.forEach((_id, index) => note(`${path}.${index}`, "ASSET", types));
      return list;
    },
    row: (path, id) => {
      if (id != null) note(path, "ROW", [definition.assetType]);
      return typeof id === "string" ? id : null;
    },
    rowIn: (file, path, id) => {
      if (id != null) note(path, "ROW", [], file);
      return typeof id === "string" ? id : null;
    },
    names: (value): value is string => typeof value === "string" && EXAMPLE_IDS.has(value),
    misfit: () => {},
    related: (file, match) => EXAMPLE_CAMPAIGN.files[file]?.find(match),
  };

  for (const record of records) definition.toCommand(structuredClone(record), refs);

  return [...found.values()].sort((first, second) => first.path.localeCompare(second.path));
}

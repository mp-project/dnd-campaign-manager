/**
 * What an import file may hold, as the backend describes it (`importGuide.json`, written by
 * `npm run api:types` from the modules' create schemas and the example adventure): the fields of
 * each kind's records, the fields naming other entries, the example. Turned here into rows for
 * people and into the instruction an AI follows to write such a file.
 */
import type { MessageKey } from "@/core/i18n/keys";

type JsonSchema = Record<string, unknown>;

export type GuideReference = { path: string; names: "ASSET" | "ROW"; types: string[]; file?: string };

export type GuideKind = {
  contentType: string;
  assetType: string;
  schema: JsonSchema;
  references: GuideReference[];
  example: Record<string, unknown>[];
};

/** A data file only a whole campaign brings: content, or rows joining content (`assetType` null). */
export type GuideCampaignFile = Omit<GuideKind, "assetType"> & { assetType: string | null };

export type ImportGuide = {
  format: string;
  formatVersion: number;
  kinds: GuideKind[];
  /** Pictures and files, which only a ZIP file brings: the data file describing them and how an entry names one. */
  media: {
    dataFile: string;
    schema: JsonSchema;
    example: { file: Record<string, unknown>; assignment: Record<string, unknown> };
  };
  example: { format: string; formatVersion: number; files: Record<string, Record<string, unknown>[]> };
  /** A whole campaign: the files beyond the kinds, the order all are written in, and a complete example. */
  campaign: {
    order: string[];
    files: GuideCampaignFile[];
    example: { manifest: Record<string, unknown>; files: Record<string, Record<string, unknown>[]> };
  };
};

/** The guide, loaded once when it is first needed (a chunk of its own, ~90 kB compressed). */
let loading: Promise<ImportGuide> | null = null;

export function loadImportGuide(): Promise<ImportGuide> {
  loading ??= import("@/core/api/generated/importGuide.json").then((module) => module.default as unknown as ImportGuide);
  return loading;
}

/** One field of a record as a row: its path (`rewards.items[].quantity`), depth and what it takes. */
export type GuideField = {
  path: string;
  name: string;
  depth: number;
  required: boolean;
  /** `text`, `number`, `integer`, `yes/no`, `list`, `object`, `id`, or the allowed values. */
  type: string;
  values: string[];
  /** For lists of numbers or texts: least and most. */
  limits: string | null;
};

/** Rows deeper than this are left to the schema (rule definitions nest deep). */
const MAX_DEPTH = 2;

/**
 * The fields of a kind's records as rows, nested objects and list entries below their field (up to
 * `MAX_DEPTH`); alternatives of a union (item categories) are merged, a field required in every one.
 */
export function guideFields(schema: JsonSchema): GuideField[] {
  const defs = (schema.$defs ?? {}) as Record<string, JsonSchema>;
  const rows: GuideField[] = [];

  walkObject(resolveSchema(schema, defs), defs, "", 0, rows);
  return rows;
}

function resolveSchema(node: JsonSchema, defs: Record<string, JsonSchema>, seen = new Set<string>()): JsonSchema {
  if (typeof node.$ref === "string") {
    const name = node.$ref.replace("#/$defs/", "");

    if (seen.has(name)) return { type: "object" };
    return resolveSchema(defs[name] ?? {}, defs, new Set([...seen, name]));
  }
  return node;
}

/** The alternatives a schema stands for (one for a plain schema), without `null`. */
function alternatives(node: JsonSchema, defs: Record<string, JsonSchema>): JsonSchema[] {
  const resolved = resolveSchema(node, defs);
  const list = (resolved.anyOf ?? resolved.oneOf) as JsonSchema[] | undefined;

  if (!list) return [resolved];
  return list.flatMap((item) => alternatives(item, defs)).filter((item) => item.type !== "null");
}

function walkObject(node: JsonSchema, defs: Record<string, JsonSchema>, prefix: string, depth: number, rows: GuideField[]): void {
  const objects = alternatives(node, defs).filter((item) => item.type === "object" && typeof item.properties === "object");
  const names = [...new Set(objects.flatMap((item) => Object.keys(item.properties as JsonSchema)))];

  for (const name of names) {
    const holders = objects.filter((item) => name in (item.properties as JsonSchema));
    const required = holders.length === objects.length && holders.every((item) => ((item.required as string[] | undefined) ?? []).includes(name));
    const path = prefix ? `${prefix}.${name}` : name;
    // Every alternative's version of the field, so a union's values (item categories) all show.
    const options = holders.flatMap((item) => alternatives((item.properties as Record<string, JsonSchema>)[name] as JsonSchema, defs));
    const values = [...new Set(options.flatMap((item) => (Array.isArray(item.enum) ? item.enum.map(String) : item.const !== undefined ? [String(item.const)] : [])))];
    const first = options[0] ?? {};

    rows.push({ path, name, depth, required, type: typeOf(options), values, limits: limitsOf(first) });
    if (depth >= MAX_DEPTH) continue;
    if (first.type === "object") walkObject({ anyOf: options }, defs, path, depth + 1, rows);
    if (first.type === "array" && first.items) {
      const items = resolveSchema(first.items as JsonSchema, defs);

      if (alternatives(items, defs).some((item) => item.type === "object")) walkObject(items, defs, `${path}[]`, depth + 1, rows);
    }
  }
}

function typeOf(options: JsonSchema[]): string {
  const types = new Set(
    options.map((item) => {
      if (item.enum || item.const !== undefined) return "values";
      if (item["x-reference"] === true) return "id";
      return String(item.type ?? "any");
    }),
  );

  return [...types].join(" | ");
}

function limitsOf(node: JsonSchema): string | null {
  const parts: string[] = [];

  if (typeof node.minimum === "number" || typeof node.maximum === "number") parts.push(`${node.minimum ?? "…"}–${node.maximum ?? "…"}`);
  if (typeof node.maxLength === "number") parts.push(`≤ ${node.maxLength}`);
  if (typeof node.maxItems === "number") parts.push(`≤ ${node.maxItems}×`);
  return parts.length > 0 ? parts.join(", ") : null;
}

/** A file of the import format holding these records per kind. */
export function importFile(guide: Pick<ImportGuide, "format" | "formatVersion">, files: Record<string, unknown[]>) {
  return { format: guide.format, formatVersion: guide.formatVersion, files };
}

/** Saves a value as a JSON file in the browser (nothing goes over the network). */
export function downloadJson(fileName: string, value: unknown): void {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: "application/json" }));
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.click();
  // Firefox and Safari read the address only after the click returned: it goes a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Texts the instruction is made of, translated by the caller. */
type Translate = (key: MessageKey, named?: Record<string, unknown>) => string;

/**
 * The instruction for an AI writing an import file of these kinds: the task, the rules of the
 * format, then per kind the fields naming other entries, the JSON Schema of a record and the example.
 * `edition` (2014 or 2024) is the campaign's; without one the AI asks.
 */
export function importInstruction(params: {
  guide: ImportGuide;
  kinds: readonly GuideKind[];
  kindName: (contentType: string) => string;
  edition: number | null;
  language: string;
  t: Translate;
}): string {
  const { guide, kinds, t } = params;
  const several = kinds.length > 1;
  const skeleton = importFile(guide, Object.fromEntries(kinds.map((kind) => [kind.contentType, ["…"]])));
  const rules = [
    t("import-export.guide.ai.rules.ids"),
    t("import-export.guide.ai.rules.asset"),
    several ? t("import-export.guide.ai.rules.referencesSeveral") : t("import-export.guide.ai.rules.referencesOne"),
    t("import-export.guide.ai.rules.values"),
    t("import-export.guide.ai.rules.keys"),
    t("import-export.guide.ai.rules.text", { language: params.language }),
    t("import-export.guide.ai.rules.units"),
    params.edition ? t("import-export.guide.ai.rules.edition", { edition: params.edition }) : t("import-export.guide.ai.rules.editionAsk"),
    t("import-export.guide.ai.rules.media"),
    t("import-export.guide.ai.rules.unknown"),
    t("import-export.guide.ai.rules.balance"),
  ];
  const parts = [
    `# ${t("import-export.guide.ai.title")}`,
    t("import-export.guide.ai.task", { kinds: kinds.map((kind) => params.kindName(kind.contentType)).join(", ") }),
    t("import-export.guide.ai.answer"),
    fence(skeleton),
    `## ${t("import-export.guide.ai.rulesTitle")}`,
    rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"),
  ];

  for (const kind of kinds) {
    const references = kind.references.map((reference) => `- \`${reference.path}\`: ${referenceText(guide, reference, t)}`);

    parts.push(
      `## ${params.kindName(kind.contentType)} (\`files.${kind.contentType}\`)`,
      references.length > 0 ? `${t("import-export.guide.ai.references")}\n${references.join("\n")}` : t("import-export.guide.ai.noReferences"),
      t("import-export.guide.ai.schema"),
      fence(withoutMedia(kind.schema)),
      t("import-export.guide.ai.example"),
      fence(kind.example),
    );
  }
  parts.push(`## ${t("import-export.guide.ai.materialTitle")}`, t("import-export.guide.ai.material"));

  return `${parts.join("\n\n")}\n`;
}

/** A record's schema without its pictures: the instruction asks for a JSON file, which can't hold any. */
function withoutMedia(schema: JsonSchema): JsonSchema {
  for (const key of ["oneOf", "anyOf"] as const) {
    if (Array.isArray(schema[key])) return { ...schema, [key]: (schema[key] as JsonSchema[]).map(withoutMedia) };
  }
  const properties = Object.fromEntries(Object.entries((schema.properties ?? {}) as JsonSchema).filter(([name]) => name !== "media"));

  return { ...schema, properties };
}

/** The same for a file of a whole campaign, where every kind has its own data file. */
export function campaignReferenceText(guide: ImportGuide, reference: GuideReference, t: Translate): string {
  if (reference.names === "ROW" && !reference.file) return t("import-export.guide.ai.referenceRow");
  const files = reference.file
    ? [reference.file]
    : [...guide.kinds, ...guide.campaign.files].filter((kind) => kind.assetType && reference.types.includes(kind.assetType)).map((kind) => kind.contentType);

  return files.length > 0
    ? t("import-export.guide.ai.referenceAsset", { files: files.map((file) => `\`data/${file}.json\``).join(", ") })
    : t("import-export.guide.ai.referenceAny");
}

/** Where the entry a field names stands: an entry of the same kind, of other files, or only existing content. */
export function referenceText(guide: ImportGuide, reference: GuideReference, t: Translate): string {
  if (reference.names === "ROW") return t("import-export.guide.ai.referenceRow");
  const files = reference.types.flatMap((type) => guide.kinds.filter((kind) => kind.assetType === type).map((kind) => `\`files.${kind.contentType}\``));
  const others = reference.types.filter((type) => !guide.kinds.some((kind) => kind.assetType === type));
  const parts = [
    files.length > 0 ? t("import-export.guide.ai.referenceAsset", { files: files.join(", ") }) : null,
    others.length > 0 ? t("import-export.guide.ai.referenceExisting", { types: others.join(", ") }) : null,
  ];

  return parts.filter((part) => part !== null).join(" ");
}

function fence(value: unknown): string {
  return `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
}

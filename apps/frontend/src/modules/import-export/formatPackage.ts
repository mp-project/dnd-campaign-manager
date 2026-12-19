import type { MessageKey } from "@/core/i18n/keys";

import { CAMPAIGN_EXAMPLE, campaignFiles, campaignLayout, STORYLINE_RULES, storylineExample } from "./campaignGuide";
import { campaignReferenceText, type ImportGuide, importFile, importInstruction } from "./guide";
import { campaignExampleEntries, mediaLayout, pictureExampleEntries } from "./mediaExample";
import { type ZipEntry, zipBytes } from "./zip";

type Translate = (key: MessageKey, named?: Record<string, unknown>) => string;

/** What the package describes: one kind of content, several kinds in one file, or a whole campaign. */
type FormatScope = string;

const MIXED = "content";
const CAMPAIGN = "campaign";

/** The ready ZIP file with a picture. */
export const PICTURE_EXAMPLE = "example-with-picture.zip";

/** What to mind with pictures, in the order shown. */
export const MEDIA_RULES = ["root", "ids", "role", "visibility", "crop", "types", "duplicates"] as const;

/**
 * The files of the downloadable import guide, built from `importGuide.json` (written from the
 * backend's create schemas and example adventure, so it never drifts from what the import takes):
 * a guide in Markdown with the structure and the instruction for an AI, per kind the JSON Schema of
 * a record and an example file, and how pictures come along with a ready ZIP file. For several kinds
 * or a campaign also the example adventure and everything only a whole campaign brings (storylines,
 * scenes, canvas, rules, characters …): each data file with its schema, and a complete example
 * campaign, unpacked and as a ZIP file ready to import.
 */
export function formatPackageEntries(params: {
  guide: ImportGuide;
  scope: FormatScope;
  kindName: (contentType: string) => string;
  edition: number | null;
  t: Translate;
}): ZipEntry[] {
  const { guide, scope, t } = params;
  const several = scope === CAMPAIGN || scope === MIXED;
  const kinds = guide.kinds.filter((kind) => several || kind.contentType === scope);
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  const entries: ZipEntry[] = [];
  const files = [
    `- \`schema/<${t("import-export.formatInfo.zip.kind")}>.schema.json\`: ${t("import-export.formatInfo.zip.schemaFiles")}`,
    `- \`examples/<${t("import-export.formatInfo.zip.kind")}>.json\`: ${t("import-export.formatInfo.zip.exampleFiles")}`,
    `- \`schema/${guide.media.dataFile}.schema.json\`: ${t("import-export.formatInfo.zip.mediaSchemaFile")}`,
    `- \`examples/${PICTURE_EXAMPLE}\`: ${t("import-export.formatInfo.zip.pictureFile")}`,
  ];
  const [shown] = kinds;

  if (several) {
    files.push(
      `- \`examples/example-adventure.json\`: ${t("import-export.formatInfo.zip.adventureFile")}`,
      `- \`examples/${CAMPAIGN_EXAMPLE}\`: ${t("import-export.formatInfo.zip.campaignFile")}`,
      `- \`campaign/\`: ${t("import-export.formatInfo.zip.campaignFolder")}`,
    );
  }

  const readme = [
    `# ${t("import-export.formatInfo.zip.title")}`,
    t("import-export.formatInfo.zip.intro", { format: guide.format, version: guide.formatVersion }),
    `## ${t("import-export.formatInfo.zip.contentsTitle")}`,
    files.join("\n"),
    `## ${t("import-export.formatInfo.zip.structureTitle")}`,
    t("import-export.formatInfo.zip.structure"),
    fence(importFile(guide, Object.fromEntries(kinds.slice(0, 2).map((kind) => [kind.contentType, ["…"]])))),
    `## ${t("import-export.formatInfo.zip.kindsTitle")}`,
    kinds.map((kind) => `- \`files.${kind.contentType}\`: ${params.kindName(kind.contentType)}`).join("\n"),
  ];

  if (shown) {
    readme.push(
      `## ${t("import-export.formatInfo.zip.mediaTitle")}`,
      t("import-export.formatInfo.zip.media"),
      fence(mediaLayout(guide, shown.contentType)),
      `\`manifest.json\`:`,
      fence({ format: guide.format, formatVersion: guide.formatVersion }),
      t("import-export.formatInfo.zip.mediaFilesLead", { file: `data/${guide.media.dataFile}.json` }),
      fence([guide.media.example.file]),
      t("import-export.formatInfo.zip.assignmentLead", { file: `data/${shown.contentType}.json` }),
      fence([{ id: "…", asset: { title: "…" }, media: [guide.media.example.assignment] }]),
      // i18n-dynamic: import-export.formatInfo.mediaRules.*
      MEDIA_RULES.map((rule) => `- ${t(`import-export.formatInfo.mediaRules.${rule}`)}`).join("\n"),
    );
    entries.push(
      { path: `schema/${guide.media.dataFile}.schema.json`, text: json(guide.media.schema) },
      { path: `examples/${PICTURE_EXAMPLE}`, bytes: zipBytes(pictureExampleEntries(guide, shown)) },
    );
  }
  if (several) {
    readme.push(...campaignChapter(params));
  } else {
    readme.push(`## ${t("import-export.formatInfo.zip.campaignTitle")}`, t("import-export.formatInfo.campaignOnly"));
  }
  readme.push(
    "---",
    importInstruction({ guide, kinds, kindName: params.kindName, edition: params.edition, language: t("import-export.guide.ai.language"), t }),
  );
  entries.unshift({ path: "README.md", text: `${readme.join("\n\n")}\n` });

  for (const kind of kinds) {
    entries.push(
      { path: `schema/${kind.contentType}.schema.json`, text: json(kind.schema) },
      { path: `examples/${kind.contentType}.json`, text: json(importFile(guide, { [kind.contentType]: kind.example })) },
    );
  }
  if (several) {
    const example = campaignExampleEntries(guide);

    entries.push(
      ...guide.campaign.files.map((file) => ({ path: `schema/${file.contentType}.schema.json`, text: json(file.schema) })),
      { path: "examples/example-adventure.json", text: json(guide.example) },
      { path: `examples/${CAMPAIGN_EXAMPLE}`, bytes: zipBytes(example) },
      ...example.map((entry) => ({ ...entry, path: `campaign/${entry.path}` })),
    );
  }
  return entries;
}

/** The README's part on a whole campaign: its layout, how storylines are built, and every data file with what it names. */
function campaignChapter(params: { guide: ImportGuide; kindName: (contentType: string) => string; t: Translate }): string[] {
  const { guide, t } = params;

  // i18n-dynamic: import-export.formatInfo.storylineRules.*, import-export.formatInfo.campaignFiles.*
  return [
    `## ${t("import-export.formatInfo.zip.campaignTitle")}`,
    t("import-export.formatInfo.zip.campaign"),
    fence(campaignLayout(guide)),
    "`manifest.json`:",
    fence(guide.campaign.example.manifest),
    `### ${t("import-export.formatInfo.storylineTitle")}`,
    t("import-export.formatInfo.storylineLead"),
    STORYLINE_RULES.map((rule) => `- ${t(`import-export.formatInfo.storylineRules.${rule}`)}`).join("\n"),
    ...storylineExample(guide).flatMap(({ file, records }) => [`\`data/${file}.json\`:`, fence(records)]),
    `### ${t("import-export.formatInfo.campaignFilesTitle")}`,
    t("import-export.formatInfo.zip.campaignFilesLead"),
    ...campaignFiles(guide).map((file) => {
      const own = guide.kinds.some((kind) => kind.contentType === file.contentType);
      const line = own ? params.kindName(file.contentType) : t(`import-export.formatInfo.campaignFiles.${file.contentType}` as MessageKey);
      const references = file.references.map((reference) => `- \`${reference.path}\`: ${campaignReferenceText(guide, reference, t)}`);

      return [`**\`data/${file.contentType}.json\`**: ${line}`, ...(references.length > 0 ? [references.join("\n")] : [])].join("\n\n");
    }),
  ];
}

/** The download's file name for a scope. */
export function formatPackageName(scope: FormatScope): string {
  return `questaria-import-${scope}.zip`;
}

function fence(value: unknown): string {
  return typeof value === "string" ? `\`\`\`\n${value}\n\`\`\`` : `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
}

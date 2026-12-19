import { ApiError } from "@/core/api/errors";
import { CONTENT_LANGUAGES, type ContentLanguage } from "@/core/content/language";

import {
  type ContentTranslation,
  importContentTranslations,
  type ImportedTranslation,
  type ImportedTranslationResult,
  listContentTranslations,
  type TranslatableAssetType,
} from "./api";

const TRANSLATION_FILE_FORMAT = "questaria.translations";
const FORMAT_VERSION = 1;
const PAGE_SIZE = 25;
const MAX_TEXTS = 1000;
/** Below the API's limit for one request, whatever the texts weigh in UTF-8. */
const MAX_BATCH_CHARACTERS = 2_000_000;
export const MAX_TRANSLATION_FILE_BYTES = 64 * 1024 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every kind of content the API knows; a new one is a compile error here. */
const ASSET_TYPES: Record<TranslatableAssetType, true> = {
  NOTE: true,
  FEATURE: true,
  CLASS: true,
  SUBCLASS: true,
  SPECIES: true,
  SPECIES_VARIANT: true,
  FEAT: true,
  SPELL: true,
  SPELL_LIST: true,
  ITEM: true,
  BACKGROUND: true,
  MONSTER_DEFINITION: true,
  PLAYER_CHARACTER: true,
  NPC: true,
  FACTION: true,
  MONSTER: true,
  LOCATION: true,
  EVENT: true,
  INTERACTION: true,
  ENCOUNTER: true,
  QUEST: true,
  STORYLINE: true,
  STORYLINE_SECTION: true,
  SESSION: true,
  PLAYLIST: true,
  SOUND: true,
};

type TranslatedContent = ContentTranslation & { originAssetId?: string | null };

/** A translation file: each text's original beside the translation to fill in. */
export function translationFileOf(
  contents: readonly TranslatedContent[],
  options: { language: ContentLanguage; instructions: string; onlyMissing: boolean },
) {
  return {
    format: TRANSLATION_FILE_FORMAT,
    formatVersion: FORMAT_VERSION,
    language: options.language,
    instructions: options.instructions,
    entries: contents.flatMap((content) => {
      const texts = content.texts.filter((text) => !options.onlyMissing || text.translation === null);

      return texts.length === 0
        ? []
        : [
            {
              assetId: content.assetId,
              originAssetId: content.originAssetId ?? null,
              assetType: content.assetType,
              title: content.texts.find((text) => text.path === "title")?.original ?? "",
              texts: texts.map(({ path, original, translation }) => ({ path, original, translation: translation ?? "" })),
            },
          ];
    }),
  };
}

export type TranslationFileProblem = "format" | "language" | "empty";
export type ParsedTranslationFile = {
  language: ContentLanguage;
  entries: ImportedTranslation[];
  /** Entries that name no known kind or no title. */
  unreadable: number;
};

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const idOf = (value: unknown): string | null => (typeof value === "string" && UUID.test(value) ? value : null);

function textsOf(value: unknown): ImportedTranslation["texts"] {
  return (Array.isArray(value) ? value : []).flatMap((text: unknown) => {
    if (!isRecord(text) || typeof text.path !== "string" || typeof text.translation !== "string") return [];
    const translation = text.translation.trim();

    return text.path && text.path.length <= 500 && translation
      ? [{ path: text.path, original: typeof text.original === "string" ? text.original : null, translation }]
      : [];
  });
}

/** Reads a filled-in file; texts without a translation are left out. Also takes one fenced as Markdown code, as AI answers it. */
export function parseTranslationFile(content: string): ParsedTranslationFile | TranslationFileProblem {
  let file: unknown;
  try {
    file = JSON.parse(content.replace(/^\uFEFF/, "").replace(/^\s*```(?:json)?\s*\n([\s\S]*?)\n\s*```\s*$/, "$1"));
  } catch {
    return "format";
  }
  if (!isRecord(file) || file.format !== TRANSLATION_FILE_FORMAT || file.formatVersion !== FORMAT_VERSION || !Array.isArray(file.entries)) return "format";
  const language = CONTENT_LANGUAGES.find((known) => known === (file as Json).language);
  if (!language) return "language";

  let unreadable = 0;
  const entries = file.entries.flatMap((entry: unknown): ImportedTranslation[] => {
    const assetType = isRecord(entry) && typeof entry.assetType === "string" && Object.hasOwn(ASSET_TYPES, entry.assetType) ? entry.assetType : null;
    const title = isRecord(entry) && typeof entry.title === "string" ? entry.title.trim() : "";

    if (!isRecord(entry) || !assetType || !title || title.length > 200) {
      unreadable += 1;
      return [];
    }
    const texts = textsOf(entry.texts).slice(0, MAX_TEXTS);

    return texts.length === 0
      ? []
      : [{ assetId: idOf(entry.assetId), originAssetId: idOf(entry.originAssetId), assetType: assetType as TranslatableAssetType, title, texts }];
  });

  return entries.length === 0 && unreadable === 0 ? "empty" : { language, entries, unreadable };
}

/** The entry of a file meant for one piece of content: its own, else the file's only one of that kind. */
export function entryFor(
  entries: readonly ImportedTranslation[],
  asset: { id: string; assetType: TranslatableAssetType; title: string },
): ImportedTranslation | null {
  const sameKind = entries.filter((entry) => entry.assetType === asset.assetType);
  const entry =
    sameKind.find((candidate) => candidate.assetId === asset.id) ??
    sameKind.find((candidate) => candidate.title.toLowerCase() === asset.title.toLowerCase()) ??
    (entries.length === 1 ? sameKind[0] : undefined);

  return entry ? { ...entry, assetId: asset.id } : null;
}

/** Entries in portions one request may carry. */
export function batchesOf(entries: readonly ImportedTranslation[]): ImportedTranslation[][] {
  const batches: ImportedTranslation[][] = [];
  let size = 0;

  for (const entry of entries) {
    const own = entry.texts.reduce((sum, text) => sum + text.path.length + (text.original?.length ?? 0) + text.translation.length, 0);
    const last = batches.at(-1);

    if (last && last.length < PAGE_SIZE && size + own <= MAX_BATCH_CHARACTERS) {
      last.push(entry);
      size += own;
    } else {
      batches.push([entry]);
      size = own;
    }
  }
  return batches;
}

/** Runs a request again after the time the API asks to wait, as long files ask often. */
async function patiently<T>(request: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 429 || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, (error.retryAfterSeconds ?? 5) * 1000));
    }
  }
}

/** Reads all content of a kind (or of the campaign) with its texts. */
export async function readContentTranslations(
  campaignId: string,
  language: ContentLanguage,
  options: { assetType?: TranslatableAssetType; progress(done: number): void; signal: AbortSignal },
): Promise<TranslatedContent[]> {
  const contents: TranslatedContent[] = [];
  let after: string | undefined;

  do {
    const page = await patiently(() =>
      listContentTranslations(campaignId, language, {
        limit: PAGE_SIZE,
        ...(options.assetType ? { assetType: options.assetType } : {}),
        ...(after ? { after } : {}),
      }),
    );

    contents.push(...page.data);
    options.progress(contents.length);
    after = page.after ?? undefined;
  } while (after && !options.signal.aborted);

  return contents;
}

/** Checks or writes a file's entries portion by portion; what is written stays written when a later portion fails. */
export async function bringTranslations(
  campaignId: string,
  file: Pick<ParsedTranslationFile, "language" | "entries">,
  options: { apply: boolean; outdated: boolean; progress(done: number): void; signal: AbortSignal },
): Promise<ImportedTranslationResult[]> {
  const results: ImportedTranslationResult[] = [];

  for (const entries of batchesOf(file.entries)) {
    if (options.signal.aborted) break;
    const answer = await patiently(() =>
      importContentTranslations(campaignId, file.language, { apply: options.apply, outdated: options.outdated, entries }),
    );

    results.push(...answer.entries);
    options.progress(results.length);
  }
  return results;
}

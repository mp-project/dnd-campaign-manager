import { type ContentText, contentTextsOf, line } from "#core/content/contentTexts";
import type { ContentLanguage } from "#core/content/language";
import { withShownLanguage } from "#core/content/shownLanguage";
import type { ContentTranslation, ContentTranslations } from "#core/content/translations";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError, ValidationError, VersionConflictError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { ImportedTranslationDto, ImportedTranslationResultDto, ResponseAssetTranslationDto } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { AssetType } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { AssetRow, AssetsRepository } from "#src/modules/assets/domain/repository/AssetsRepository";
import type { AssetTranslationRow, AssetTranslationsRepository } from "#src/modules/assets/domain/repository/AssetTranslationsRepository";
import type { TrackedAssetTranslation } from "#src/modules/assets/history/TrackedAssetTranslation";
import type { ContentTable, ContentTypeRegistry } from "#src/modules/assets/service/ContentTypeRegistry";

const NAME_MAX_LENGTH = 160;
const SUMMARY_MAX_LENGTH = 500;

type TextFields = Pick<AssetTranslationRow, "title" | "summary" | "texts">;

/** What a file's texts do to a translation. */
type TranslationMerge = Pick<ImportedTranslationResultDto, "status" | "reason" | "changed" | "issues">;
type MergeInput = { campaignId: string; assetId: string; language: ContentLanguage; texts: ImportedTranslationDto["texts"]; outdated: boolean };

/**
 * The translations of content: which texts it has (its type says so, `ContentTypeDefinition.texts`),
 * and writing them through the history. Rights are the caller's.
 */
export class AssetTranslations {
  constructor(
    private readonly assets: AssetsRepository,
    private readonly repository: AssetTranslationsRepository,
    private readonly tracked: TrackedAssetTranslation,
    private readonly types: ContentTypeRegistry,
  ) {}

  languagesOf(db: AppDatabase, assetId: string): Promise<ContentLanguage[]> {
    return this.repository.listOfAsset(db, assetId).then((rows) => rows.map((row) => row.language));
  }

  /** The translations of these assets as files carry them, by asset id; assets without one are left out. */
  async ofAssets(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, ContentTranslations>> {
    const byAsset = new Map<string, AssetTranslationRow[]>();

    for (const row of await this.repository.listOfAssets(db, assetIds)) {
      byAsset.set(row.assetId, [...(byAsset.get(row.assetId) ?? []), row]);
    }
    return new Map([...byAsset].map(([assetId, rows]) => [assetId, portable(rows)]));
  }

  /** The id the content has in its own module's table. */
  contentIdOf(db: AppDatabase, assetId: string, table: ContentTable): Promise<string | null> {
    return this.repository.findContentId(db, assetId, table);
  }

  /** Every text of the content, original next to translation. */
  async view(db: AppDatabase, input: { campaignId: string; assetId: string; language: ContentLanguage }): Promise<ResponseAssetTranslationDto> {
    const asset = await withShownLanguage(null, () => this.assets.findById(db, input.assetId));

    if (!asset || asset.campaignId !== input.campaignId) throw new NotFoundError("Asset not found");
    const stored = await this.repository.find(db, asset.id, input.language);
    const held = heldTexts(stored);

    return {
      assetId: asset.id,
      assetType: asset.assetType,
      originalLanguage: asset.language,
      language: input.language,
      version: stored?.version ?? null,
      texts: (await this.textsOf(db, asset)).map(({ value, ...text }) => ({ ...text, original: value, translation: held[text.path] ?? null })),
    };
  }

  /** Makes the given texts the translation; without any the translation ends. */
  async update(
    scope: ActionScope,
    input: {
      campaignId: string;
      assetId: string;
      language: ContentLanguage;
      texts: Readonly<Record<string, string>>;
      expectedVersion: number | null;
    },
  ): Promise<void> {
    const asset = await this.requireTranslatable(scope.tx, input);
    const known = new Map((await this.textsOf(scope.tx, asset)).map((text) => [text.path, text]));

    for (const [path, text] of Object.entries(input.texts)) {
      const field = known.get(path);

      if (!field) throw new ValidationError("The content has no such text", { path });
      if (text.length > field.maxLength) throw new ValidationError("The text is too long", { path, maxLength: field.maxLength });
    }
    const differing = Object.fromEntries(Object.entries(input.texts).filter(([path, text]) => known.get(path)?.value !== text));
    const current = await this.repository.find(scope.tx, asset.id, input.language);

    if ((current?.version ?? null) !== input.expectedVersion && (!current || input.expectedVersion === null)) {
      throw new VersionConflictError("The translation was changed by someone else", { currentVersion: current?.version ?? 0, conflicts: [] });
    }
    await this.write(scope, asset, input.language, fieldsOf(differing), current, input.expectedVersion ?? undefined);
  }

  /** One page of the campaign's content with its texts; content members write themselves stays out. */
  async page(
    db: AppDatabase,
    input: { campaignId: string; language: ContentLanguage; assetType?: AssetType | undefined; after?: string | undefined; limit: number },
  ): Promise<{ data: ResponseAssetTranslationDto[]; after: string | null }> {
    const types = this.types.sharedTypes().filter((type) => !input.assetType || type === input.assetType);
    const ids = await this.repository.listTranslatableIds(db, { ...input, assetTypes: types, after: input.after ?? null });
    const data: ResponseAssetTranslationDto[] = [];

    for (const assetId of ids) data.push(await this.view(db, { campaignId: input.campaignId, assetId, language: input.language }));

    return { data, after: ids.length === input.limit ? (ids.at(-1) ?? null) : null };
  }

  /** What `merge` would do now. */
  async previewMerge(db: AppDatabase, input: MergeInput): Promise<TranslationMerge> {
    return (await this.planMerge(db, input, await this.assets.findById(db, input.assetId))).outcome;
  }

  /** Adds a file's texts to the translation; texts it doesn't bring stay as they are. */
  async merge(scope: ActionScope, input: MergeInput): Promise<TranslationMerge> {
    const [locked] = await this.assets.findByIdsForUpdate(scope.tx, [input.assetId]);
    const { outcome, asset, texts, current } = await this.planMerge(scope.tx, input, locked ?? null);

    if (outcome.changed > 0 && asset) await this.write(scope, asset, input.language, fieldsOf(texts), current);

    return outcome;
  }

  private async planMerge(db: AppDatabase, input: MergeInput, asset: AssetRow | null) {
    const refused = (reason: TranslationMerge["reason"]) => ({
      outcome: { status: "REFUSED" as const, reason, changed: 0, issues: [] },
      asset: null,
      texts: {},
      current: null,
    });

    if (!asset || asset.campaignId !== input.campaignId) throw new NotFoundError("Asset not found");
    if (asset.status === "ARCHIVED") return refused("archived");
    if (!asset.language) return refused("originalLanguageMissing");
    if (asset.language === input.language) return refused("translationLanguageTaken");

    const known = new Map((await this.textsOf(db, asset)).map((text) => [text.path, text]));
    const current = await this.repository.find(db, asset.id, input.language);
    const held = heldTexts(current);
    const texts = { ...held };
    const issues: TranslationMerge["issues"] = [];

    for (const { path, original, translation } of input.texts) {
      const text = known.get(path);

      if (!text) issues.push({ path, code: "UNKNOWN_TEXT" });
      else if (translation.length > text.maxLength) issues.push({ path, code: "TOO_LONG" });
      else {
        const changedSince = original !== null && sameWords(original) !== sameWords(text.value);

        if (changedSince) issues.push({ path, code: "OUTDATED" });
        if ((!changedSince || input.outdated) && translation !== text.value) texts[path] = translation;
      }
    }
    const changed = Object.entries(texts).filter(([path, text]) => held[path] !== text).length;
    const status: TranslationMerge["status"] = changed === 0 ? "UNCHANGED" : current ? "CHANGED" : "NEW";

    return { outcome: { status, reason: null, changed, issues }, asset, texts, current };
  }

  /** The translations a file or another piece of content brings, as they are: the content they belong to may follow later. */
  async replaceAll(scope: ActionScope, input: { campaignId: string; assetId: string; translations: ContentTranslations }): Promise<void> {
    const [asset] = await this.assets.findByIds(scope.tx, [input.assetId]);

    if (!asset || asset.campaignId !== input.campaignId) throw new NotFoundError("Asset not found");
    const current = new Map((await this.repository.listOfAsset(scope.tx, asset.id)).map((row) => [row.language, row]));
    const wanted = new Map(
      (Object.entries(input.translations) as [ContentLanguage, ContentTranslation][]).filter(([language]) => language !== asset.language),
    );

    for (const [language, row] of current) {
      if (!wanted.has(language)) await scope.softDelete(this.tracked, row.id);
    }
    for (const [language, translation] of wanted) {
      await this.write(scope, asset, language, translation, current.get(language) ?? null);
    }
  }

  /** A copy of content reads the same in every language. */
  async copy(scope: ActionScope, input: { campaignId: string; fromAssetId: string; toAssetId: string }): Promise<void> {
    const rows = await this.repository.listOfAsset(scope.tx, input.fromAssetId);

    if (rows.length > 0) {
      await this.replaceAll(scope, { campaignId: input.campaignId, assetId: input.toAssetId, translations: portable(rows) });
    }
  }

  private async write(
    scope: ActionScope,
    asset: AssetRow,
    language: ContentLanguage,
    fields: TextFields,
    current: AssetTranslationRow | null,
    baseVersion?: number,
  ): Promise<void> {
    const empty = fields.title === null && fields.summary === null && Object.keys(fields.texts).length === 0;
    const set = { title: fields.title, summary: fields.summary, texts: fields.texts };

    if (!current) {
      if (!empty) await scope.create(this.tracked, { campaignId: asset.campaignId as string, assetId: asset.id, language, ...set });
    } else if (empty) {
      await scope.softDelete(this.tracked, current.id);
    } else {
      await scope.change(this.tracked, current.id, () => ({ set, ...(baseVersion === undefined ? {} : { baseVersion }) }));
    }
  }

  private async requireTranslatable(
    db: AppDatabase,
    input: { campaignId: string; assetId: string; language: ContentLanguage },
  ): Promise<AssetRow> {
    const [asset] = await this.assets.findByIdsForUpdate(db, [input.assetId]);

    if (!asset || asset.campaignId !== input.campaignId) throw new NotFoundError("Asset not found");
    if (asset.status === "ARCHIVED") throw new ConflictError("Archived assets cannot be modified");
    if (!asset.language) throw new ConflictError("State the language of the content first", { reason: "originalLanguageMissing" });
    if (asset.language === input.language) throw new ConflictError("The content is in this language already", { reason: "translationLanguageTaken" });

    return asset;
  }

  private async textsOf(db: AppDatabase, asset: AssetRow): Promise<ContentText[]> {
    const texts = this.types.get(asset.assetType)?.texts;
    const row = texts ? await this.repository.findContentRow(db, asset.id, texts) : null;
    const own = { ...line(NAME_MAX_LENGTH), within: [] };

    return [
      { ...own, path: "title", pattern: "title", value: asset.title },
      ...(asset.summary ? [{ ...own, maxLength: SUMMARY_MAX_LENGTH, path: "summary", pattern: "summary", value: asset.summary }] : []),
      ...(texts && row ? contentTextsOf(row, texts.fields) : []),
    ];
  }
}

/** Translations as files carry them, by language. */
export function portable(rows: readonly AssetTranslationRow[]): ContentTranslations {
  return Object.fromEntries(rows.map(({ language, title, summary, texts }) => [language, { title, summary, texts }]));
}

/** Line breaks and spaces at the ends may change on a file's way through an editor. */
const sameWords = (text: string): string => text.replaceAll("\r\n", "\n").trim();

function heldTexts(row: AssetTranslationRow | null): Record<string, string> {
  return row ? { ...row.texts, ...(row.title ? { title: row.title } : {}), ...(row.summary ? { summary: row.summary } : {}) } : {};
}

function fieldsOf({ title, summary, ...texts }: Record<string, string>): TextFields {
  return { title: title ?? null, summary: summary ?? null, texts };
}

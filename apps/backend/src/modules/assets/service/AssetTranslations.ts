import { type ContentText, contentTextsOf, line } from "#core/content/contentTexts";
import type { ContentLanguage } from "#core/content/language";
import { withShownLanguage } from "#core/content/shownLanguage";
import type { ContentTranslation, ContentTranslations } from "#core/content/translations";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError, ValidationError, VersionConflictError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { ResponseAssetTranslationDto } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { AssetRow, AssetsRepository } from "#src/modules/assets/domain/repository/AssetsRepository";
import type { AssetTranslationRow, AssetTranslationsRepository } from "#src/modules/assets/domain/repository/AssetTranslationsRepository";
import type { TrackedAssetTranslation } from "#src/modules/assets/history/TrackedAssetTranslation";
import type { ContentTypeRegistry } from "#src/modules/assets/service/ContentTypeRegistry";

const NAME_MAX_LENGTH = 160;
const SUMMARY_MAX_LENGTH = 500;

type TextFields = Pick<AssetTranslationRow, "title" | "summary" | "texts">;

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

function heldTexts(row: AssetTranslationRow | null): Record<string, string> {
  return row ? { ...row.texts, ...(row.title ? { title: row.title } : {}), ...(row.summary ? { summary: row.summary } : {}) } : {};
}

function fieldsOf({ title, summary, ...texts }: Record<string, string>): TextFields {
  return { title: title ?? null, summary: summary ?? null, texts };
}

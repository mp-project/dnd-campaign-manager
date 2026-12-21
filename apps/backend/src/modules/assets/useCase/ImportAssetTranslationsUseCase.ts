import type { ContentLanguage } from "#core/content/language";
import type { AppDatabase } from "#core/db/pool";
import { VersionConflictError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { mentionsIn, replaceMentions } from "#core/text/mentions";
import { UUID_PATTERN } from "#core/uuid";
import type {
  ImportAssetTranslationsDto,
  ImportedTranslationDto,
  ImportedTranslationResultDto,
  ResponseImportedTranslationsDto,
} from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { AssetRow } from "#src/modules/assets/domain/repository/AssetsRepository";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";
import type { MergeAssetTranslationUseCase } from "#src/modules/assets/useCase/MergeAssetTranslationUseCase";

type Placed = {
  /** The campaign's content by its own id or by the id it was taken over from. */
  byId: ReadonlyMap<string, string>;
  rows: ReadonlyMap<string, AssetRow>;
  named: readonly AssetRow[];
};

/**
 * Brings the translations of a file to content the campaign holds already: found by its id, by where
 * it was taken over from, else by kind and name. Only translated texts change, never the content;
 * content the person may not edit counts as not found. Each piece of content is an action of its own.
 */
export class ImportAssetTranslationsUseCase {
  constructor(
    private readonly assetsService: AssetsService,
    private readonly mergeTranslation: MergeAssetTranslationUseCase,
    private readonly copiesOf: (
      db: AppDatabase,
      campaignId: string,
      originIds: readonly string[],
    ) => Promise<{ assetId: string; originAssetId: string }[]>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; language: ContentLanguage; command: ImportAssetTranslationsDto },
  ): Promise<ResponseImportedTranslationsDto> {
    const { campaignId, language, command } = input;
    await this.assetsService.access(context, campaignId);

    const placed = await this.place(campaignId, command.entries);
    const entries: ImportedTranslationResultDto[] = [];

    for (const entry of command.entries) {
      const found = await this.find(context, campaignId, entry, placed);

      if (!found.asset) {
        entries.push({ assetId: null, title: entry.title, status: "UNMATCHED", reason: found.ambiguous ? "ambiguous" : null, changed: 0, issues: [] });
        continue;
      }
      const merge = {
        campaignId,
        assetId: found.asset.id,
        language,
        texts: entry.texts.map((text) => ({
          ...text,
          original: text.original === null ? null : this.here(text.original, placed),
          translation: this.here(text.translation, placed),
        })),
        outdated: command.outdated,
      };

      entries.push({ assetId: found.asset.id, title: found.asset.title, ...(await this.outcomeOf(context, merge, command.apply)) });
    }

    return { entries };
  }

  private async outcomeOf(context: RequestContext, merge: Parameters<MergeAssetTranslationUseCase["execute"]>[1], apply: boolean) {
    if (!apply) return this.assetsService.translations.previewMerge(this.assetsService.db, merge);
    try {
      return await this.mergeTranslation.execute(context, merge);
    } catch (error) {
      if (!(error instanceof VersionConflictError)) throw error;
      return { status: "REFUSED" as const, reason: "changedMeanwhile" as const, changed: 0, issues: [] };
    }
  }

  /** Looks up everything the entries and their mentions name, at once. */
  private async place(campaignId: string, entries: readonly ImportedTranslationDto[]): Promise<Placed> {
    const { db } = this.assetsService;
    const mentioned = entries.flatMap((entry) =>
      entry.texts.flatMap((text) => [...mentionsIn(text.translation), ...mentionsIn(text.original ?? "")]).filter((mention) => mention.type !== "user"),
    );
    const named = entries.flatMap((entry) => [entry.assetId, entry.originAssetId]).filter((id): id is string => id !== null);
    const ids = [...new Set([...named, ...mentioned.map((mention) => mention.id).filter((id) => UUID_PATTERN.test(id))])];
    const copies = await this.copiesOf(db, campaignId, ids);
    const rows = new Map(
      [...(await this.assetsService.findMany([...ids, ...copies.map((copy) => copy.assetId)], db)).values()]
        .filter((asset) => asset.campaignId === campaignId)
        .map((asset) => [asset.id, asset]),
    );
    const byId = new Map(copies.filter((copy) => rows.has(copy.assetId)).map((copy) => [copy.originAssetId, copy.assetId]));

    for (const id of rows.keys()) byId.set(id, id);

    return {
      byId,
      rows,
      named: await this.assetsService.listByNames(
        db,
        campaignId,
        [...new Set(entries.map((entry) => entry.assetType))],
        entries.map((entry) => entry.title),
      ),
    };
  }

  private async find(
    context: RequestContext,
    campaignId: string,
    entry: ImportedTranslationDto,
    placed: Placed,
  ): Promise<{ asset: AssetRow | null; ambiguous: boolean }> {
    const known = [entry.assetId, entry.originAssetId].map((id) => (id ? placed.rows.get(placed.byId.get(id) ?? "") : undefined));
    const byId = known.find((asset) => asset?.assetType === entry.assetType);
    const candidates = byId
      ? [byId]
      : placed.named.filter((asset) => asset.assetType === entry.assetType && asset.title.toLowerCase() === entry.title.toLowerCase());
    const writable: AssetRow[] = [];

    for (const asset of candidates) {
      if (await this.assetsService.canWriteAsset(context, { campaignId, assetId: asset.id })) writable.push(asset);
    }

    return { asset: writable.length === 1 ? (writable[0] as AssetRow) : null, ambiguous: writable.length > 1 };
  }

  /** A text naming content where it is in this campaign; what it doesn't hold becomes its plain name. */
  private here(text: string, placed: Placed): string {
    return replaceMentions(text, (mention) => (mention.type === "user" ? mention.id : (placed.byId.get(mention.id) ?? null)));
  }
}

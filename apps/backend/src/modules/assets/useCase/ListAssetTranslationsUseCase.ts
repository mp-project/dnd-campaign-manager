import type { ContentLanguage } from "#core/content/language";
import type { AppDatabase } from "#core/db/pool";
import type { RequestContext } from "#core/http/requestContext";
import type { RequestAssetTranslationsQueryDto, ResponseAssetTranslationsDto } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

/** The texts of the campaign's content page by page, for a translation file of game master and editors. */
export class ListAssetTranslationsUseCase {
  constructor(
    private readonly assetsService: AssetsService,
    private readonly originsOf: (db: AppDatabase, assetIds: readonly string[]) => Promise<Map<string, string>>,
  ) {}

  async execute(
    context: RequestContext,
    input: RequestAssetTranslationsQueryDto & { campaignId: string; language: ContentLanguage },
  ): Promise<ResponseAssetTranslationsDto> {
    const { db, translations } = this.assetsService;
    await this.assetsService.assertCanWrite(context, "EDIT", input.campaignId, db);

    const { data, after } = await translations.page(db, input);
    const origins = await this.originsOf(
      db,
      data.map((content) => content.assetId),
    );

    return { data: data.map((content) => ({ ...content, originAssetId: origins.get(content.assetId) ?? null })), after };
  }
}

import type { ContentLanguage } from "#core/content/language";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseAssetTranslationDto } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

/** The texts of content next to their translation, for whoever may edit the content. */
export class GetAssetTranslationUseCase {
  constructor(private readonly assetsService: AssetsService) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; assetId: string; language: ContentLanguage },
  ): Promise<ResponseAssetTranslationDto> {
    await this.assetsService.assertCanWriteAsset(context, "EDIT", input, this.assetsService.db);

    return this.assetsService.translations.view(this.assetsService.db, input);
  }
}

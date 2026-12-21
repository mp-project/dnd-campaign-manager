import type { RequestContext } from "#core/http/requestContext";
import { type ResponseAssetLicenseDto, toAssetLicenseResponse } from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

/**
 * The licence of content, for everybody who may read it: whoever sees the text sees whom to name.
 * With it the language it is in and those it is translated into.
 */
export class GetAssetLicenseUseCase {
  constructor(private readonly assetsService: AssetsService) {}

  async execute(context: RequestContext, input: { campaignId: string; assetId: string }): Promise<ResponseAssetLicenseDto> {
    const access = await this.assetsService.access(context, input.campaignId);

    const asset = await this.assetsService.requireReadable(access, input.assetId);

    return toAssetLicenseResponse(
      asset,
      await this.assetsService.translations.languagesOf(this.assetsService.db, asset.id),
      await this.assetsService.canWriteAsset(context, input),
    );
  }
}

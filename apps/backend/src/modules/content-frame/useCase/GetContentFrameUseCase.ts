import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestContentFrameParamsDto } from "#src/modules/content-frame/domain/dto/RequestContentFrameDto";
import type { ResponseContentFrameDto } from "#src/modules/content-frame/domain/dto/ResponseContentFrameDto";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";

/** What a window around content shows besides its body, for whoever reads the content; the rights are resolved once. */
export class GetContentFrameUseCase {
  constructor(
    private readonly assets: PublicService<AssetsService>,
    private readonly media: MediaModuleDependencies["service"],
    private readonly origins: ImportExportModuleDependencies["origins"],
  ) {}

  async execute(context: RequestContext, { campaignId, assetId }: RequestContentFrameParamsDto): Promise<ResponseContentFrameDto> {
    const access = await this.assets.access(context, campaignId);
    const asset = await this.assets.requireReadable(access, assetId);
    const { contentId, facet, license } = await this.assets.frameOf(context, campaignId, asset);
    const [origin] = await this.origins.describedOf(campaignId, [asset.id], access.isFullView);
    const [cover] = await this.media.coversFor(access, [asset], { role: "COVER", variants: ["thumbnail", "display"] });

    return {
      assetId: asset.id,
      assetType: asset.assetType,
      contentId,
      name: asset.title,
      status: asset.status,
      facet,
      license,
      origin: origin ?? null,
      cover: cover ?? null,
    };
  }
}

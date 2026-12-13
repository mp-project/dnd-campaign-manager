import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { PreviewCharacterDto } from "#src/modules/characters/domain/dto/PreviewCharacterDto";
import type { ResponseCharacterPreviewDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

/** Computes a build without storing it: names, sheet and every choice, as the viewer reads the campaign. */
export class PreviewCharacterUseCase {
  constructor(
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; command: PreviewCharacterDto }): Promise<ResponseCharacterPreviewDto> {
    const access = await this.assets.access(context, input.campaignId);

    return this.service.preview(access, { ...input.command, campaignId: input.campaignId });
  }
}

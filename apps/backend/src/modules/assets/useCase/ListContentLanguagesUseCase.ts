import { shownLanguage } from "#core/content/shownLanguage";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseContentLanguagesDto } from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

/** The languages the content of a campaign is in, as far as the viewer reads it: whether there is anything to switch. */
export class ListContentLanguagesUseCase {
  constructor(private readonly assetsService: AssetsService) {}

  async execute(context: RequestContext, campaignId: string): Promise<ResponseContentLanguagesDto> {
    const access = await this.assetsService.access(context, campaignId);

    return { languages: await this.assetsService.listLanguages(access), shown: shownLanguage() };
  }
}

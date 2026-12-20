import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestContentFrameParamsDto } from "#src/modules/content-frame/domain/dto/RequestContentFrameDto";
import type { ResponseContentAppearancesDto } from "#src/modules/content-frame/domain/dto/ResponseContentAppearancesDto";
import type { EncountersModuleDependencies } from "#src/modules/encounters/index";
import type { FactionsModuleDependencies } from "#src/modules/factions/index";
import type { QuestsModuleDependencies } from "#src/modules/quests/index";
import type { StorylinesModuleDependencies } from "#src/modules/storylines/index";

type Lists = FactionsModuleDependencies["useCases"] &
  QuestsModuleDependencies["useCases"] &
  EncountersModuleDependencies["useCases"] &
  StorylinesModuleDependencies["useCases"];

/** The factions, quests, encounters and scenes content appears in, as far as the viewer reads them. */
export class GetContentAppearancesUseCase {
  constructor(
    private readonly assets: PublicService<AssetsService>,
    private readonly lists: Lists,
  ) {}

  async execute(
    context: RequestContext,
    { campaignId, assetId }: RequestContentFrameParamsDto,
  ): Promise<ResponseContentAppearancesDto> {
    const access = await this.assets.access(context, campaignId);
    const asset = await this.assets.requireReadable(access, assetId);
    const involved = { campaignId, query: { involvedAssetId: asset.id } };
    const factions =
      asset.assetType === "NPC"
        ? await this.lists.listFactions.listFor(access, { campaignId, query: { memberAssetId: asset.id } })
        : { data: [] };
    const quests = await this.lists.listQuests.listFor(access, involved);
    const encounters = await this.lists.listEncounters.listFor(access, involved);
    const scenes = access.isFullView ? await this.lists.listStorylineSections.listFor(access, involved) : { data: [] };

    return { factions: factions.data, quests: quests.data, encounters: encounters.data, scenes: scenes.data };
  }
}

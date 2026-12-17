import type { HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseRecentContentDto } from "#src/modules/assets/domain/dto/ResponseRecentContentDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";

const SHOWN = 8;
/** Read more than shown: some are archived since or no longer readable. */
const CANDIDATES = 40;

/**
 * The dashboard's "recently edited": content the viewer changed lately (from the history) in their
 * active campaigns, as long as it isn't archived and they still read it (`READ`).
 */
export class ListMyRecentContentUseCase {
  constructor(
    private readonly service: AssetsService,
    private readonly history: HistoryPort,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext): Promise<ResponseRecentContentDto> {
    const actorId = context.actorId;
    if (!actorId) return { data: [] };

    const memberships = new Map((await this.campaigns.listMembershipsOf(actorId)).map((campaign) => [campaign.id, campaign]));
    const recent = await this.history.listRecentAssetsOf(this.service.db, actorId, [...memberships.keys()], CANDIDATES);
    const rows = new Map(
      (await this.service.repository.findByIds(this.service.db, recent.map((entry) => entry.assetId))).map((asset) => [asset.id, asset]),
    );
    const readable = new Set<string>();

    for (const campaignId of new Set(recent.map((entry) => entry.campaignId))) {
      const own = [...rows.values()].filter((asset) => asset.campaignId === campaignId && asset.status !== "ARCHIVED");
      if (own.length === 0) continue;
      const access = await this.service.access(context, campaignId);

      for (const id of await access.readableIds("READ", own)) readable.add(id);
    }

    const data: ResponseRecentContentDto["data"] = [];
    for (const entry of recent) {
      const asset = rows.get(entry.assetId);
      const campaign = memberships.get(entry.campaignId);

      if (!asset || !campaign || !readable.has(asset.id)) continue;
      data.push({
        assetId: asset.id,
        assetType: asset.assetType,
        name: asset.title,
        campaign: { id: campaign.id, slug: campaign.slug, name: campaign.name },
        changedAt: entry.changedAt.toISOString(),
      });
      if (data.length === SHOWN) break;
    }
    return { data };
  }
}

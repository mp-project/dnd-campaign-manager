import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetRow, AssetsService } from "#src/modules/assets/index";
import type { ContentSharesModuleDependencies } from "#src/modules/content-shares/index";
import type { ResponseGameBoardDto } from "#src/modules/game-table/domain/dto/ResponseGameBoardDto";
import type { GameTableRunRow } from "#src/modules/game-table/domain/repository/GameTableRepository";
import { CHARACTER_TYPE, type GameTableService, SCENE_TYPE } from "#src/modules/game-table/service/GameTableService";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { SessionsModuleDependencies } from "#src/modules/sessions/index";
import type { StorylinesModuleDependencies } from "#src/modules/storylines/index";

type GameBoardSources = {
  assets: PublicService<AssetsService>;
  sessions: SessionsModuleDependencies["service"];
  storylines: StorylinesModuleDependencies["service"];
  contentShares: ContentSharesModuleDependencies["service"];
  media: MediaModuleDependencies["service"];
};

/**
 * The board of the running session as the viewer sees it. Game master and editors get it as a
 * preview of the players' board; players only what reached them (and so does whoever looks through
 * a player's eyes, `#core/campaign/viewAs`).
 */
export class GetGameBoardUseCase {
  constructor(
    private readonly service: GameTableService,
    private readonly sources: GameBoardSources,
  ) {}

  async execute(context: RequestContext, { campaignId }: { campaignId: string }): Promise<ResponseGameBoardDto> {
    const { assets, sessions } = this.sources;
    const access = await assets.access(context, campaignId);
    const running = await sessions.running(campaignId);
    const run = running ? await this.service.repository.findRun(this.service.db, running.session.id) : null;

    if (!running?.session.startedAt || !run) return { session: null, shown: null };

    const actorId = assets.assertAuthenticated(context);
    const invited = access.isFullView || running.session.participantIds.includes(actorId);
    const sees = async (assetId: string) =>
      access.isFullView
        ? this.sources.contentShares.isShared(campaignId, assetId)
        : (await this.sources.contentShares.listReceived({ campaignId, actorId })).some(({ share }) => share.assetId === assetId);
    const reads = (asset: AssetRow) => (asset.assetType === CHARACTER_TYPE ? access.allows("READ", asset) : sees(asset.id));

    return {
      session: {
        name: invited ? running.asset.title : null,
        number: running.session.number,
        startedAt: running.session.startedAt.toISOString(),
        pausedAt: run.pausedAt?.toISOString() ?? null,
        pausedMs: run.pausedMs,
      },
      shown: await this.shownOf(run, sees, reads),
    };
  }

  private async shownOf(
    run: GameTableRunRow,
    sees: (assetId: string) => Promise<boolean>,
    reads: (asset: AssetRow) => Promise<boolean>,
  ): Promise<ResponseGameBoardDto["shown"]> {
    if (!run.shownAt) return null;

    const shownAt = run.shownAt.toISOString();

    if (run.shownMediaId) {
      const link = await this.sources.media.shownPictureLink(run.campaignId, run.shownMediaId);
      return { kind: "PICTURE", picture: link ? { link, altText: null } : null, shownAt };
    }
    if (!run.shownAssetId) return null;

    const asset = (await this.sources.assets.findMany([run.shownAssetId])).get(run.shownAssetId);

    if (!asset) return null;
    if (asset.assetType === SCENE_TYPE) return this.sceneOf(run, asset.id, shownAt, sees);
    if (asset.status !== "ACTIVE" || !(await reads(asset))) return null;

    return { kind: "CONTENT", asset: { id: asset.id, assetType: asset.assetType, title: asset.title }, shownAt };
  }

  /** Without a picture of its own a scene shows its place's, if the viewer knows the place already. */
  private async sceneOf(
    run: GameTableRunRow,
    sceneAssetId: string,
    shownAt: string,
    sees: (assetId: string) => Promise<boolean>,
  ): Promise<ResponseGameBoardDto["shown"]> {
    const scene = await this.sources.storylines.sceneForPlayers(run.campaignId, sceneAssetId, run.shownVariantKey);

    if (!scene) return null;

    const placeId = scene.locationAssetId && (await sees(scene.locationAssetId)) ? scene.locationAssetId : null;
    const covers = await this.sources.media.playerCoverLinks(placeId ? [sceneAssetId, placeId] : [sceneAssetId]);
    const picture = covers.get(sceneAssetId) ?? (placeId ? covers.get(placeId) : undefined) ?? null;

    return { kind: "SCENE", readAloudHtml: scene.readAloudHtml, picture, shownAt };
  }
}

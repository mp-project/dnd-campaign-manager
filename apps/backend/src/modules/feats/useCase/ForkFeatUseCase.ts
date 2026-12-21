import type { PublicService } from "#core/app/publicService";
import type { ContentViewer } from "#core/content/viewer";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { type AssetsService, ContentMutation, type ContentWriter } from "#src/modules/assets/index";
import type { ForkFeatDto } from "#src/modules/feats/domain/dto/CreateFeatDto";
import { type ResponseFeatFullDto, toFeatFullResponse } from "#src/modules/feats/domain/dto/ResponseFeatDto";
import { FEAT_ACTIONS } from "#src/modules/feats/history/TrackedFeat";
import type { FeatContent, FeatsService } from "#src/modules/feats/service/FeatsService";
import type { MediaModuleDependencies } from "#src/modules/media/index";

type ForkInput = { campaignId: string; featId: string; command: ForkFeatDto };

/**
 * Copies a feat of the catalog (global or the campaign's own) into a new custom feat of the
 * campaign. The source must be readable in the catalog; the copy is checked like a new feat and
 * gets the source's pictures (the same files, see `MediaService.copyAssignments`).
 */
export class ForkFeatUseCase extends ContentMutation<FeatContent, ForkInput, ResponseFeatFullDto> {
  protected readonly action = FEAT_ACTIONS.fork;
  /** Viewers resolved before the transaction, so it needs no second connection. */
  private readonly viewers = new WeakMap<ForkInput, ContentViewer>();

  constructor(
    history: HistoryPort,
    writer: ContentWriter<FeatContent>,
    private readonly featsService: FeatsService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly mediaService: MediaModuleDependencies["service"],
  ) {
    super(history, writer);
  }

  protected override async prepare(context: RequestContext, input: ForkInput): Promise<void> {
    this.viewers.set(input, await this.assetsService.resolveCampaignViewer(context, input.campaignId));
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: ForkInput) {
    const actorId = this.writer.actorIdOf(context);
    const viewer = this.viewers.get(input) as ContentViewer;
    const source = await this.featsService.requireReadableFeat(
      await this.assetsService.accessFor(viewer, scope.tx),
      input.featId,
      "CATALOG",
      scope.tx,
    );

    const copy = await this.featsService.forkFeat(scope, { actorId, campaignId: input.campaignId, source }, input.command);
    await this.assetsService.copyLicenseAndTranslations(scope, {
      campaignId: input.campaignId,
      fromAssetId: source.asset.id,
      toAssetId: copy.asset.id,
    });
    await this.mediaService.copyAssignments(scope, {
      campaignId: input.campaignId,
      fromAssetId: source.asset.id,
      toAssetId: copy.asset.id,
    });

    return toFeatFullResponse(copy);
  }
}

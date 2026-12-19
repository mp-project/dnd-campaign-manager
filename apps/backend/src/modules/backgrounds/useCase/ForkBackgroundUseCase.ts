import type { PublicService } from "#core/app/publicService";
import type { ContentViewer } from "#core/content/viewer";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { type AssetsService, ContentMutation, type ContentWriter } from "#src/modules/assets/index";
import type { ForkBackgroundDto } from "#src/modules/backgrounds/domain/dto/CreateBackgroundDto";
import {
  type ResponseBackgroundFullDto,
  toBackgroundFullResponse,
} from "#src/modules/backgrounds/domain/dto/ResponseBackgroundDto";
import { BACKGROUND_ACTIONS } from "#src/modules/backgrounds/history/TrackedBackground";
import type { BackgroundContent, BackgroundsService } from "#src/modules/backgrounds/service/BackgroundsService";
import type { MediaModuleDependencies } from "#src/modules/media/index";

type ForkInput = { campaignId: string; backgroundId: string; command: ForkBackgroundDto };

/**
 * Copies a background of the catalog (global or the campaign's own) into a new custom background of
 * the campaign. The source must be readable in the catalog; the copy is checked like a new
 * background and gets the source's pictures (the same files, see `MediaService.copyAssignments`).
 */
export class ForkBackgroundUseCase extends ContentMutation<BackgroundContent, ForkInput, ResponseBackgroundFullDto> {
  protected readonly action = BACKGROUND_ACTIONS.fork;
  /** Viewers resolved before the transaction, so it needs no second connection. */
  private readonly viewers = new WeakMap<ForkInput, ContentViewer>();

  constructor(
    history: HistoryPort,
    writer: ContentWriter<BackgroundContent>,
    private readonly backgroundsService: BackgroundsService,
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
    const source = await this.backgroundsService.requireReadableBackground(
      await this.assetsService.accessFor(viewer, scope.tx),
      input.backgroundId,
      "CATALOG",
      scope.tx,
    );

    const copy = await this.backgroundsService.forkBackground(
      scope,
      { actorId, campaignId: input.campaignId, source },
      input.command,
    );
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

    return toBackgroundFullResponse(copy);
  }
}

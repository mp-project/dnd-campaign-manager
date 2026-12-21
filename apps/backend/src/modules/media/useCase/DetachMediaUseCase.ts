import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import { ASSET_MEDIA_ACTIONS } from "#src/modules/media/history/TrackedAssetMedia";
import { MediaService } from "#src/modules/media/service/MediaService";
import type { MediaWriteRules } from "#src/modules/media/service/MediaWriteRules";

type DetachMediaInput = { campaignId: string; assetId: string; assignmentId: string };

export class DetachMediaUseCase extends MutationUseCase<DetachMediaInput, void> {
  protected readonly action = ASSET_MEDIA_ACTIONS.detach;

  constructor(
    history: HistoryPort,
    private readonly mediaService: MediaService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly writeRules: MediaWriteRules,
  ) {
    super(history);
  }

  protected async authorize(
    context: RequestContext,
    input: DetachMediaInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    // Authors take any picture off their own content (the file stays the uploader's).
    await this.writeRules.assertCanChangeAssetMedia(context, { campaignId: input.campaignId, assetId: input.assetId }, db);

    return authorized();
  }

  protected async perform(
    scope: ActionScope,
    _context: RequestContext,
    input: DetachMediaInput,
  ): Promise<void> {
    await this.mediaService.detach(scope, input);
  }
}

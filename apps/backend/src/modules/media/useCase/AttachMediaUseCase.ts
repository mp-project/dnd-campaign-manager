import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { AttachMediaDto } from "#src/modules/media/domain/dto/RequestMediaDto";
import {
  type ResponseAssetMediaFullDto,
  toAssetMediaFullResponse,
} from "#src/modules/media/domain/dto/ResponseMediaDto";
import { ASSET_MEDIA_ACTIONS } from "#src/modules/media/history/TrackedAssetMedia";
import { MediaService } from "#src/modules/media/service/MediaService";
import type { MediaWriteRules } from "#src/modules/media/service/MediaWriteRules";

type AttachMediaInput = {
  campaignId: string;
  assetId: string;
  command: AttachMediaDto;
};

export class AttachMediaUseCase extends MutationUseCase<AttachMediaInput, ResponseAssetMediaFullDto> {
  protected readonly action = ASSET_MEDIA_ACTIONS.attach;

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
    input: AttachMediaInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    await this.writeRules.assertCanChangeAssetMedia(context, { campaignId: input.campaignId, assetId: input.assetId }, db);

    return authorized();
  }

  protected async perform(
    scope: ActionScope,
    context: RequestContext,
    input: AttachMediaInput,
  ): Promise<ResponseAssetMediaFullDto> {
    const { assignment, file } = await this.mediaService.attach(
      scope,
      {
        campaignId: input.campaignId,
        assetId: input.assetId,
        // Players attach only what they uploaded themselves, so no file of the game master becomes readable.
        onlyUploadedBy: this.writeRules.isEditor(context, input.campaignId) ? null : context.actorId,
      },
      input.command,
    );

    return toAssetMediaFullResponse(assignment, file);
  }
}

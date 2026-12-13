import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { UpdateAssetMediaDto } from "#src/modules/media/domain/dto/RequestMediaDto";
import {
  type ResponseUpdateAssetMediaDto,
  toAssetMediaFullResponse,
} from "#src/modules/media/domain/dto/ResponseMediaDto";
import type { MediaFileRow } from "#src/modules/media/domain/repository/MediaRepository";
import { ASSET_MEDIA_ACTIONS } from "#src/modules/media/history/TrackedAssetMedia";
import { MediaService } from "#src/modules/media/service/MediaService";
import type { MediaWriteRules } from "#src/modules/media/service/MediaWriteRules";

type UpdateAssetMediaInput = {
  campaignId: string;
  assetId: string;
  assignmentId: string;
  command: UpdateAssetMediaDto;
};

export class UpdateAssetMediaUseCase extends MutationUseCase<
  UpdateAssetMediaInput,
  ResponseUpdateAssetMediaDto
> {
  protected readonly action = ASSET_MEDIA_ACTIONS.update;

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
    input: UpdateAssetMediaInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    await this.writeRules.assertCanChangeAssetMedia(context, { campaignId: input.campaignId, assetId: input.assetId }, db);
    await this.writeRules.assertMayChangeAssignment(context, input, this.mediaService, db);

    return authorized();
  }

  protected async perform(
    scope: ActionScope,
    _context: RequestContext,
    input: UpdateAssetMediaInput,
  ): Promise<ResponseUpdateAssetMediaDto> {
    const { row, merged } = await this.mediaService.updateAssignment(scope, input);
    const file = await this.mediaService.repository.findFileById(scope.tx, row.mediaId);

    return { ...toAssetMediaFullResponse(row, file as MediaFileRow), merged };
  }
}

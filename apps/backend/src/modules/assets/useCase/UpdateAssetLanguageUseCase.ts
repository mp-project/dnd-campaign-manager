import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import {
  type ResponseAssetLicenseDto,
  toAssetLicenseResponse,
  type UpdateAssetLanguageDto,
} from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

type UpdateAssetLanguageInput = { campaignId: string; assetId: string; command: UpdateAssetLanguageDto };

/** States or takes back the language of content, for whoever may edit it. */
export class UpdateAssetLanguageUseCase extends MutationUseCase<UpdateAssetLanguageInput, ResponseAssetLicenseDto> {
  protected readonly action = ACTION_EVENTS.asset.updateLanguage.action;

  constructor(
    history: HistoryPort,
    private readonly assetsService: AssetsService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: UpdateAssetLanguageInput, db: AppDatabase): Promise<Authorization> {
    await this.assetsService.assertCanWriteAsset(context, "EDIT", input, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateAssetLanguageInput): Promise<ResponseAssetLicenseDto> {
    const { row } = await this.assetsService.updateLanguage(scope, {
      campaignId: input.campaignId,
      assetId: input.assetId,
      language: input.command.language,
      baseVersion: input.command.expectedVersion,
    });

    return toAssetLicenseResponse(row, await this.assetsService.translations.languagesOf(scope.tx, row.id), true);
  }
}

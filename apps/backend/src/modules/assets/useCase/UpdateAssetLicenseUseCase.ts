import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import {
  type ResponseAssetLicenseDto,
  toAssetLicenseResponse,
  type UpdateAssetLicenseDto,
} from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

type UpdateAssetLicenseInput = { campaignId: string; assetId: string; command: UpdateAssetLicenseDto };

/** States or takes back the licence of content, for whoever may edit it. */
export class UpdateAssetLicenseUseCase extends MutationUseCase<UpdateAssetLicenseInput, ResponseAssetLicenseDto> {
  protected readonly action = ACTION_EVENTS.asset.updateLicense.action;

  constructor(
    history: HistoryPort,
    private readonly assetsService: AssetsService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: UpdateAssetLicenseInput, db: AppDatabase): Promise<Authorization> {
    await this.assetsService.assertCanWriteAsset(context, "EDIT", input, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateAssetLicenseInput): Promise<ResponseAssetLicenseDto> {
    const { row } = await this.assetsService.updateLicense(scope, {
      campaignId: input.campaignId,
      assetId: input.assetId,
      license: input.command.license,
      baseVersion: input.command.expectedVersion,
    });

    return toAssetLicenseResponse(row, await this.assetsService.translations.languagesOf(scope.tx, row.id), true);
  }
}

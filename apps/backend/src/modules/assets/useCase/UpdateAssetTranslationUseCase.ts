import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import {
  type ResponseAssetLicenseDto,
  toAssetLicenseResponse,
  type UpdateAssetTranslationDto,
} from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

type UpdateAssetTranslationInput = { campaignId: string; assetId: string; command: UpdateAssetTranslationDto };

/** Makes two pieces of content language versions of each other, or takes one out, for whoever may edit both. */
export class UpdateAssetTranslationUseCase extends MutationUseCase<UpdateAssetTranslationInput, ResponseAssetLicenseDto> {
  protected readonly action = ACTION_EVENTS.asset.updateTranslation.action;

  constructor(
    history: HistoryPort,
    private readonly assetsService: AssetsService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: UpdateAssetTranslationInput, db: AppDatabase): Promise<Authorization> {
    await this.assetsService.assertCanWriteAsset(context, "EDIT", input, db);
    if (input.command.otherAssetId) {
      await this.assetsService.assertCanWriteAsset(context, "EDIT", { campaignId: input.campaignId, assetId: input.command.otherAssetId }, db);
    }

    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: UpdateAssetTranslationInput): Promise<ResponseAssetLicenseDto> {
    const { otherAssetId, expectedVersion } = input.command;
    const target = { campaignId: input.campaignId, assetId: input.assetId, baseVersion: expectedVersion };
    const { row } = otherAssetId
      ? await this.assetsService.linkTranslation(scope, { ...target, otherAssetId })
      : await this.assetsService.updateTranslationGroup(scope, { ...target, translationGroupId: null });

    return toAssetLicenseResponse(row, await this.assetsService.translationsOf(context, row, scope.tx), true);
  }
}

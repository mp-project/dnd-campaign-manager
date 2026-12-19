import type { ContentLanguage } from "#core/content/language";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import type { ResponseAssetTranslationDto, UpdateAssetTranslationDto } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

type UpdateAssetTranslationInput = { campaignId: string; assetId: string; language: ContentLanguage; command: UpdateAssetTranslationDto };

/** Adds, changes or removes the translation of content into a language, for whoever may edit the content. */
export class UpdateAssetTranslationUseCase extends MutationUseCase<UpdateAssetTranslationInput, ResponseAssetTranslationDto> {
  protected readonly action = ACTION_EVENTS.asset.updateTranslation.action;

  constructor(
    history: HistoryPort,
    private readonly assetsService: AssetsService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: UpdateAssetTranslationInput, db: AppDatabase): Promise<Authorization> {
    await this.assetsService.assertCanWriteAsset(context, "EDIT", input, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateAssetTranslationInput): Promise<ResponseAssetTranslationDto> {
    const { campaignId, assetId, language, command } = input;
    await this.assetsService.translations.update(scope, { campaignId, assetId, language, ...command });

    return this.assetsService.translations.view(scope.tx, { campaignId, assetId, language });
  }
}

import type { ContentLanguage } from "#core/content/language";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import type { ImportedTranslationDto, ImportedTranslationResultDto } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

type MergeAssetTranslationInput = {
  campaignId: string;
  assetId: string;
  language: ContentLanguage;
  texts: ImportedTranslationDto["texts"];
  outdated: boolean;
};
type MergeAssetTranslationResult = Pick<ImportedTranslationResultDto, "status" | "reason" | "changed" | "issues">;

/** Adds a file's texts to the translation of one piece of content, an action of its own in the history. */
export class MergeAssetTranslationUseCase extends MutationUseCase<MergeAssetTranslationInput, MergeAssetTranslationResult> {
  protected readonly action = ACTION_EVENTS.asset.updateTranslation.action;

  constructor(
    history: HistoryPort,
    private readonly assetsService: AssetsService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: MergeAssetTranslationInput, db: AppDatabase): Promise<Authorization> {
    await this.assetsService.assertCanWriteAsset(context, "EDIT", input, db);

    return authorized();
  }

  protected perform(scope: ActionScope, _context: RequestContext, input: MergeAssetTranslationInput): Promise<MergeAssetTranslationResult> {
    return this.assetsService.translations.merge(scope, input);
  }
}

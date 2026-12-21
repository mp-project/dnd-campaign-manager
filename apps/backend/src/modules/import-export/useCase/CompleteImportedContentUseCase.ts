import type { ContentLanguage } from "#core/content/language";
import type { ContentLicense } from "#core/content/license";
import type { ContentTranslations } from "#core/content/translations";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/definition";
import type { CampaignImports, ImportMediaAssignment } from "#src/modules/import-export/imports/CampaignImports";

const ASSET_ACTIONS = actionNames(ACTION_EVENTS.asset);

type CompleteImportedContentInput = {
  campaignId: string;
  assetId: string;
  tagNames: readonly string[];
  /** The licence the file states; left out where it says nothing about it. */
  license?: ContentLicense | null;
  /** The language the file states, likewise. */
  language?: ContentLanguage | null;
  /** Its texts in other languages, likewise. */
  translations?: ContentTranslations;
  /** Files already stored for the import, with how the entry showed them. */
  media: readonly ImportMediaAssignment[];
  /** Assignments the file no longer shows, ended before the new ones are made. */
  endedMediaIds?: readonly string[];
};

/**
 * Gives content an import wrote the tags (by name, missing ones created), the licence, the language, the translations and the pictures
 * the file brought, in one action of the asset. The entry itself was created by its module's use case.
 * Answers how many assignments were refused (not valid as the file gave them).
 */
export class CompleteImportedContentUseCase extends MutationUseCase<CompleteImportedContentInput, number> {
  protected readonly action = ASSET_ACTIONS.completeImport;

  constructor(
    history: HistoryPort,
    private readonly imports: CampaignImports,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: CompleteImportedContentInput, db: AppDatabase): Promise<Authorization> {
    await this.imports.parts().content.assertCanWrite(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: CompleteImportedContentInput): Promise<number> {
    const { content, tags, media } = this.imports.parts();
    let refused = 0;

    if (input.tagNames.length > 0) {
      await tags.assignByNames(scope, { campaignId: input.campaignId, assetId: input.assetId, names: input.tagNames });
    }
    if (input.license !== undefined) {
      await content.updateLicense(scope, { campaignId: input.campaignId, assetId: input.assetId, license: input.license });
    }
    if (input.language !== undefined) {
      await content.updateLanguage(scope, { campaignId: input.campaignId, assetId: input.assetId, language: input.language });
    }
    if (input.translations !== undefined) {
      await content.updateTranslations(scope, { campaignId: input.campaignId, assetId: input.assetId, translations: input.translations });
    }
    for (const assignmentId of input.endedMediaIds ?? []) {
      await media.detach(scope, { campaignId: input.campaignId, assetId: input.assetId, assignmentId });
    }
    for (const assignment of input.media) {
      if (!(await media.attach(scope, { campaignId: input.campaignId, assetId: input.assetId, assignment }))) refused += 1;
    }

    return refused;
  }
}

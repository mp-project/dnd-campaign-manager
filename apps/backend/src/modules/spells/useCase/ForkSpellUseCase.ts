import type { PublicService } from "#core/app/publicService";
import type { ContentViewer } from "#core/content/viewer";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { type AssetsService, ContentMutation, type ContentWriter } from "#src/modules/assets/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { ForkSpellDto } from "#src/modules/spells/domain/dto/CreateSpellDto";
import { type ResponseSpellFullDto, toSpellFullResponse } from "#src/modules/spells/domain/dto/ResponseSpellDto";
import { SPELL_ACTIONS } from "#src/modules/spells/history/TrackedSpell";
import type { SpellContent, SpellsService } from "#src/modules/spells/service/SpellsService";

type ForkInput = { campaignId: string; spellId: string; command: ForkSpellDto };

/**
 * Copies a spell of the catalog (global or the campaign's own) into a new custom spell of the
 * campaign. The source must be readable in the catalog; the copy is checked like a new spell and
 * gets the source's pictures (the same files, see `MediaService.copyAssignments`).
 */
export class ForkSpellUseCase extends ContentMutation<SpellContent, ForkInput, ResponseSpellFullDto> {
  protected readonly action = SPELL_ACTIONS.fork;
  /** Viewers resolved before the transaction, so it needs no second connection. */
  private readonly viewers = new WeakMap<ForkInput, ContentViewer>();

  constructor(
    history: HistoryPort,
    writer: ContentWriter<SpellContent>,
    private readonly spellsService: SpellsService,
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
    const source = await this.spellsService.requireReadableSpell(
      await this.assetsService.accessFor(viewer, scope.tx),
      input.spellId,
      "CATALOG",
      scope.tx,
    );

    const copy = await this.spellsService.forkSpell(scope, { actorId, campaignId: input.campaignId, source }, input.command);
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

    return toSpellFullResponse(copy);
  }
}

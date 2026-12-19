import type { PublicService } from "#core/app/publicService";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { type AssetsService, ContentMutation, type ContentWriter } from "#src/modules/assets/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { DuplicateEncounterDto } from "#src/modules/encounters/domain/dto/CreateEncounterDto";
import type { ResponseEncounterFullDto } from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import { ENCOUNTER_ACTIONS } from "#src/modules/encounters/history/TrackedEncounter";
import type { EncounterContent, EncountersService } from "#src/modules/encounters/service/EncountersService";

type DuplicateInput = { campaignId: string; encounterId: string; command: DuplicateEncounterDto };

/**
 * Copies an encounter of the campaign into a new, planned one, which also gets the source's pictures
 * (cover and battle map: the same files, see `MediaService.copyAssignments`).
 */
export class DuplicateEncounterUseCase extends ContentMutation<EncounterContent, DuplicateInput, ResponseEncounterFullDto> {
  protected readonly action = ENCOUNTER_ACTIONS.duplicate;

  constructor(
    history: HistoryPort,
    writer: ContentWriter<EncounterContent>,
    private readonly service: EncountersService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly media: MediaModuleDependencies["service"],
  ) {
    super(history, writer);
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: DuplicateInput) {
    const source = await this.service.requireCampaignEncounter(scope.tx, input);

    const copy = await this.service.duplicateEncounter(scope, {
      actorId: this.writer.actorIdOf(context),
      source,
      name: input.command.name,
    });

    await this.assetsService.copyLicenseAndTranslations(scope, {
      campaignId: input.campaignId,
      fromAssetId: source.asset.id,
      toAssetId: copy.asset.id,
    });
    await this.media.copyAssignments(scope, {
      campaignId: input.campaignId,
      fromAssetId: source.asset.id,
      toAssetId: copy.asset.id,
    });

    return this.service.toFullResponse(copy, scope.tx);
  }
}

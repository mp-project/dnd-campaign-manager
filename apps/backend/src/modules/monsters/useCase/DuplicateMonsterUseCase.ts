import type { PublicService } from "#core/app/publicService";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { type AssetsService, ContentMutation, type ContentWriter } from "#src/modules/assets/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { DuplicateMonsterDto } from "#src/modules/monsters/domain/dto/CreateMonsterDto";
import type { ResponseMonsterFullDto } from "#src/modules/monsters/domain/dto/ResponseMonsterDto";
import { MONSTER_ACTIONS } from "#src/modules/monsters/history/TrackedMonster";
import type { MonsterContent, MonstersService } from "#src/modules/monsters/service/MonstersService";

type DuplicateInput = { campaignId: string; monsterId: string; command: DuplicateMonsterDto };

/**
 * Copies a monster of the campaign with its stat block and loot into a new monster, which also gets
 * the source's pictures (the same files, see `MediaService.copyAssignments`).
 */
export class DuplicateMonsterUseCase extends ContentMutation<MonsterContent, DuplicateInput, ResponseMonsterFullDto> {
  protected readonly action = MONSTER_ACTIONS.duplicate;

  constructor(
    history: HistoryPort,
    writer: ContentWriter<MonsterContent>,
    private readonly service: MonstersService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly media: MediaModuleDependencies["service"],
  ) {
    super(history, writer);
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: DuplicateInput) {
    const source = await this.service.requireCampaignMonster(scope.tx, input);

    const copy = await this.service.duplicateMonster(scope, {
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

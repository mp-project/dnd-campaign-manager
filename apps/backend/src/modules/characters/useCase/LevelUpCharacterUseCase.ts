import type { PublicService } from "#core/app/publicService";
import { MutationUseCase } from "#core/history/MutationUseCase";
import { authorized, type Authorization } from "#core/history/authorization";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { LevelUpDto } from "#src/modules/characters/domain/dto/LevelUpDto";
import type { ResponseCharacterFullDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { CharacterWithAsset } from "#src/modules/characters/domain/repository/CharactersRepository";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

type LevelUpInput = { campaignId: string; characterId: string; command: LevelUpDto };

/**
 * One level more for a character: its player (up to the level available) or game master and
 * editors. Answers with the whole character, its sheet computed anew.
 */
export class LevelUpCharacterUseCase extends MutationUseCase<LevelUpInput, ResponseCharacterFullDto, CharacterWithAsset> {
  protected readonly action = CHARACTER_ACTIONS.levelUp;

  constructor(
    history: HistoryPort,
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext, input: LevelUpInput): Promise<CharacterWithAsset> {
    const access = await this.assets.access(context, input.campaignId);
    return this.service.requireReadableCharacter(access, input);
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: LevelUpInput, found: CharacterWithAsset) {
    await this.service.writer.assertMayChange?.(context, found, "EDIT", scope.tx);
    const { record, gained, classKey } = await this.service.levelUp(scope, {
      found,
      actorId: this.service.actorIdOf(context),
      command: input.command,
    });
    scope.describe({ classKey, gained, mode: input.command.hitPoints.mode });
    return this.service.toWriteResponse(record, context, scope.tx);
  }
}

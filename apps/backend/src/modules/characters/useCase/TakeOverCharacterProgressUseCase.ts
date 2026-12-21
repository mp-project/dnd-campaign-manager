import { MutationUseCase } from "#core/history/MutationUseCase";
import { authorized, type Authorization } from "#core/history/authorization";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

type TakeOverProgressInput = { characterId: string; experience: number; milestoneLevel: number | null };

/** The campaign import's last step of a character: its experience and milestone as exported. */
export class TakeOverCharacterProgressUseCase extends MutationUseCase<TakeOverProgressInput, void> {
  protected readonly action = CHARACTER_ACTIONS.completeImport;

  constructor(
    history: HistoryPort,
    private readonly service: CharactersService,
  ) {
    super(history);
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: TakeOverProgressInput): Promise<void> {
    await this.service.takeOverProgress(scope, input.characterId, { experience: input.experience, milestoneLevel: input.milestoneLevel });
  }
}

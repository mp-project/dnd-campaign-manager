import { MutationUseCase } from "#core/history/MutationUseCase";
import { authorized, type Authorization } from "#core/history/authorization";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AwardExperienceDto, ResponseProgressChangeDto } from "#src/modules/characters/domain/dto/ProgressDto";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

type AwardExperienceInput = { campaignId: string; command: AwardExperienceDto };

/** Game master and editors (the route's permission) advance the group's characters in one action, undone as one. */
export class AwardExperienceUseCase extends MutationUseCase<AwardExperienceInput, ResponseProgressChangeDto> {
  protected readonly action = CHARACTER_ACTIONS.awardExperience;

  constructor(
    history: HistoryPort,
    private readonly service: CharactersService,
  ) {
    super(history);
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: AwardExperienceInput) {
    return this.service.awardExperience(scope, input.campaignId, input.command);
  }
}

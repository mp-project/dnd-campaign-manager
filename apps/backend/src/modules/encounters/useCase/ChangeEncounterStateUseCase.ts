import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseEncounterStateDto } from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import type { ChangeEncounterStateDto } from "#src/modules/encounters/domain/dto/UpdateEncounterDto";
import { ENCOUNTER_ACTIONS } from "#src/modules/encounters/history/TrackedEncounter";
import type { EncountersService } from "#src/modules/encounters/service/EncountersService";

type ChangeStateInput = { campaignId: string; encounterId: string; command: ChangeEncounterStateDto };

/**
 * Moves the encounter to another state; reaching or leaving a victory or defeat books or takes back the group's
 * reputation in the same action.
 */
export class ChangeEncounterStateUseCase extends MutationUseCase<ChangeStateInput, ResponseEncounterStateDto> {
  protected readonly action = ENCOUNTER_ACTIONS.changeState;

  constructor(
    history: HistoryPort,
    private readonly service: EncountersService,
  ) {
    super(history);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: ChangeStateInput) {
    const found = await this.service.requireCampaignEncounter(scope.tx, input);
    const reputation = await this.service.changeState(scope, found, input.command);
    const response = await this.service.toFullResponse(await this.service.requireEncounter(scope.tx, found.encounter.id), scope.tx);

    return { ...response, reputation };
  }
}

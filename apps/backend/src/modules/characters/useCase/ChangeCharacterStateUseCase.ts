import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { ChangeCharacterStateDto } from "#src/modules/characters/domain/dto/ChangeCharacterStateDto";
import {
  type ResponseCharacterStateChangeDto,
  toCharacterStateChangeResponse,
} from "#src/modules/characters/domain/dto/ResponseCharacterStateDto";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";
import { stateLimitsOf } from "#src/modules/characters/service/CharacterStateService";

type ChangeCharacterStateInput = { campaignId: string; characterId: string; command: ChangeCharacterStateDto };

/**
 * One change of a character's live state at the table (damage, healing, conditions, resources,
 * slots, a rest). The state has no history: the change logs its own event and tells the members
 * after the commit. The maxima come from the sheet, computed before the transaction.
 */
export class ChangeCharacterStateUseCase {
  constructor(
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(context: RequestContext, input: ChangeCharacterStateInput): Promise<ResponseCharacterStateChangeDto> {
    const { states } = this.service;
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableCharacter(access, input);

    await states.assertMayChange(access, found, input.command, this.service.db);

    const resolved = await this.service.resolveSheet(found, access);
    const limits = stateLimitsOf(resolved);
    const command = await states.commandOf(input.command, resolved, access, this.service.db);
    const { row, result, hitPointChange } = await this.service.transactionManager.inTransaction((tx) =>
      states.apply(tx, found, limits, command, this.service.actorIdOf(context)),
    );

    logEvent(LOG_EVENTS.character.stateChanged, { id: found.character.id, action: input.command.action }, { campaignId: input.campaignId });
    this.realtime.invalidate({ kind: "campaignMembers", campaignId: input.campaignId }, { resource: "characters", campaignId: input.campaignId });

    const shown = await this.service.shownStateLimits(access, resolved);

    return toCharacterStateChangeResponse(found.character.id, row, shown, result, hitPointChange);
  }
}

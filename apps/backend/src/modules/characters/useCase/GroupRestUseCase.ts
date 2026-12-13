import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { GroupRestDto } from "#src/modules/characters/domain/dto/GroupRestDto";
import type { ResponseGroupRestDto } from "#src/modules/characters/domain/dto/ResponseCharacterStateDto";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";
import { stateLimitsOf } from "#src/modules/characters/service/CharacterStateService";

/**
 * The game master lets the whole group rest (or the characters named): every active character of
 * the campaign gets the rest in one action. The route lets only game master and editors in.
 */
export class GroupRestUseCase {
  constructor(
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; command: GroupRestDto }): Promise<ResponseGroupRestDto> {
    const access = await this.assets.access(context, input.campaignId);
    const named = input.command.characterIds ? new Set(input.command.characterIds) : null;
    const characters = (await this.service.list(access, { campaignId: input.campaignId })).filter(
      (found) => found.asset.status !== "ARCHIVED" && (!named || named.has(found.character.id)),
    );
    const entries = await Promise.all(
      characters.map(async (found) => ({ found, limits: stateLimitsOf(await this.service.resolveSheet(found, access)) })),
    );

    const { rested, skipped } = await this.service.transactionManager.inTransaction((tx) =>
      this.service.states.restAll(tx, entries, input.command.kind, this.service.actorIdOf(context)),
    );

    logEvent(LOG_EVENTS.character.groupRested, { kind: input.command.kind, count: rested.length }, { campaignId: input.campaignId });
    if (rested.length > 0) {
      this.realtime.invalidate({ kind: "campaignMembers", campaignId: input.campaignId }, { resource: "characters", campaignId: input.campaignId });
    }

    // Characters named that can't rest (archived, unknown, of another campaign) are named as skipped.
    const missing = [...(named ?? [])].filter((id) => !characters.some((found) => found.character.id === id));
    return { characterIds: rested, skippedIds: [...skipped, ...missing] };
  }
}

import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { CommandSpell, StateCommand } from "#src/modules/characters/domain/CharacterState";
import type { ChangeCharacterStateDto } from "#src/modules/characters/domain/dto/ChangeCharacterStateDto";
import {
  type ResponseCharacterStateChangeDto,
  toCharacterStateChangeResponse,
} from "#src/modules/characters/domain/dto/ResponseCharacterStateDto";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";
import type { ResolvedCharacter } from "#src/modules/characters/service/CharacterSheetService";
import { stateLimitsOf } from "#src/modules/characters/service/CharacterStateService";
import type { SpellsModuleDependencies } from "#src/modules/spells/index";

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
    private readonly spells: SpellsModuleDependencies["service"],
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(context: RequestContext, input: ChangeCharacterStateInput): Promise<ResponseCharacterStateChangeDto> {
    const { states } = this.service;
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableCharacter(access, input);

    await states.assertMayChange(access, found, input.command, this.service.db);

    const resolved = await this.service.resolveSheet(found, access);
    const limits = stateLimitsOf(resolved);
    const command = await this.commandOf(input.command, resolved, access);
    const { row, result, hitPointChange } = await this.service.transactionManager.inTransaction((tx) =>
      states.apply(tx, found, limits, command, this.service.actorIdOf(context)),
    );

    logEvent(LOG_EVENTS.character.stateChanged, { id: found.character.id, action: input.command.action }, { campaignId: input.campaignId });
    this.realtime.invalidate({ kind: "campaignMembers", campaignId: input.campaignId }, { resource: "characters", campaignId: input.campaignId });

    const shown = await this.service.shownStateLimits(access, resolved);

    return toCharacterStateChangeResponse(found.character.id, row, shown, result, hitPointChange);
  }

  /**
   * The command as the rules take it. Spells it names are loaded here: their level, concentration
   * and ritual tag. A spell a whole-list caster prepares anew must be one the campaign offers, on the
   * class's list and not above what the class casts (409 `notOnList`).
   */
  private async commandOf(command: ChangeCharacterStateDto, resolved: ResolvedCharacter, access: ContentAccess): Promise<StateCommand> {
    if (command.action !== "PREPARE_SPELL" && command.action !== "CAST_SPELL") return this.service.states.toCommand(command);

    const found = (await this.spells.findByAssetIds(this.service.db, [command.spellAssetId])).get(command.spellAssetId);
    if (!found) throw new NotFoundError("Spell not found", { spellAssetId: command.spellAssetId });
    const spell: CommandSpell = {
      spellAssetId: found.asset.id,
      level: found.spell.level,
      concentration: found.spell.requiresConcentration,
      ritual: found.spell.isRitual,
    };

    if (command.action === "CAST_SPELL") return { action: "CAST_SPELL", spell, slot: command.slot };

    const casting = resolved.spellcasting.find((entry) => entry.classKey === command.classKey);
    if (command.prepared && casting?.preparationMode === "PREPARED") {
      const check = await this.spells.checkSpellAccess(
        access,
        found.spell.id,
        { spellListAssetIds: casting.spellListAssetId ? [casting.spellListAssetId] : [], maximumSpellLevel: casting.maxSpellLevel },
        this.service.db,
      );
      if (!check.allowed) throw new ConflictError("The class can't prepare this spell", { reason: "notOnList", reasons: check.reasons });
    }

    return { action: "PREPARE_SPELL", classKey: command.classKey, spell, prepared: command.prepared };
  }
}

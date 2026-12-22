import { randomInt } from "node:crypto";

import { CHRONICLED_EVENTS, chronicledDomainEvent, chronicledEvent } from "#core/chronicle/events";
import type { ChronicleFact } from "#core/chronicle/fact";
import type { AppDatabase } from "#core/db/pool";
import type { EventBus } from "#core/events/EventBus";
import { ConflictError, ForbiddenError, NotFoundError } from "#core/error/http/index";
import type { ContentAccess } from "#src/modules/assets/index";
import type { CampaignSettingsModuleDependencies } from "#src/modules/campaign-settings/index";
import {
  applyStateCommand,
  type CommandSpell,
  dieFaces,
  type StateCommand,
  type StoredCharacterState,
  type StateLimits,
  type StateResult,
} from "#src/modules/characters/domain/CharacterState";
import type { ChangeCharacterStateDto } from "#src/modules/characters/domain/dto/ChangeCharacterStateDto";
import {
  type ResponseCharacterStateDto,
  toCharacterStateResponse,
} from "#src/modules/characters/domain/dto/ResponseCharacterStateDto";
import type { CharacterWithAsset } from "#src/modules/characters/domain/repository/CharactersRepository";
import type { CharacterStateRepository, CharacterStateRow } from "#src/modules/characters/domain/repository/CharacterStateRepository";
import type { ResolvedCharacter } from "#src/modules/characters/service/CharacterSheetService";
import type { SpellsModuleDependencies } from "#src/modules/spells/index";

/** Rolls one die of the given faces (1..faces). */
type DieRoller = (faces: number) => number;

const rollDie: DieRoller = (faces) => randomInt(1, faces + 1);

/** Statuses of a granted feature that don't count (replaced by another, locked behind a choice, gone). */
const INACTIVE_FEATURE = new Set(["REPLACED", "LOCKED", "UNAVAILABLE"]);

/** What the live state of a character is measured against, from its computed sheet. */
export function stateLimitsOf(resolved: ResolvedCharacter): StateLimits {
  const resources = new Map<string, StateLimits["resources"][number]>();

  for (const feature of resolved.features) {
    if (!feature.resolved || INACTIVE_FEATURE.has(feature.status)) continue;
    for (const resource of feature.resolved.resources) {
      if (resource.maximum === null || resource.maximum < 1) continue;
      const id = `${feature.featureAssetId}:${resource.key}`;
      resources.set(id, {
        id,
        featureAssetId: feature.featureAssetId,
        key: resource.key,
        name: resource.name,
        max: Math.floor(resource.maximum),
        recovery: resource.recovery,
      });
    }
  }

  return {
    maxHitPoints: resolved.sheet.hitPoints.max.value,
    constitutionModifier: resolved.sheet.abilities.find((row) => row.ability === "con")?.modifier ?? 0,
    hitDice: resolved.sheet.hitPoints.hitDice,
    resources: [...resources.values()],
    slots: resolved.spellSlots.slots,
    pact: resolved.spellSlots.pact,
    editionYear: resolved.editionYear,
    preparation: resolved.spellcasting
      .filter((casting) => casting.preparationMode !== "NONE")
      .map((casting) => ({ classKey: casting.classKey, mode: casting.preparationMode, max: casting.preparedSpells })),
    spells: resolved.spells.map((spell) => ({ spellAssetId: spell.spellAssetId, origin: spell.origin, classKey: spell.classKey })),
  };
}

/**
 * What the chronicle keeps of a live state change: what happens at the table (damage, healing,
 * conditions, exhaustion, death saves, rests, cast spells) with the hit points after it. Bookkeeping
 * (resources, slots, hit dice, preparing, coins, corrections) is left out.
 */
function stateFactOf(command: StateCommand, state: StoredCharacterState, limits: StateLimits): ChronicleFact["params"] | null {
  const after = {
    hitPoints: Math.max(0, limits.maxHitPoints - state.hitPointLoss),
    maxHitPoints: limits.maxHitPoints,
    dead: state.deathSaves.failures >= 3,
  };

  switch (command.action) {
    case "DAMAGE":
    case "HEAL":
      return { action: command.action, amount: command.amount, ...after };
    case "DEATH_SAVE":
      return { action: command.action, result: command.result, ...after };
    case "STABILIZE":
    case "LONG_REST":
    case "SHORT_REST":
      return { action: command.action, ...after };
    case "CONDITION":
      return { action: command.action, condition: command.condition, active: command.active };
    case "EXHAUSTION":
      return { action: command.action, level: command.level };
    case "CAST_SPELL":
      return { action: command.action, spellAssetId: command.spell.spellAssetId, slot: command.slot };
    default:
      return null;
  }
}

const archivedConflict = () => new ConflictError("Archived characters have no live state to change", { reason: "characterArchived" });

/**
 * Changes of a character's live state: who may change it, and the command applied under the
 * state row's lock. Game master, editors and administrators change every character; the player
 * their own while the campaign's `playerRights.changeHitPoints` allows it, and never grants
 * themselves inspiration.
 */
export class CharacterStateService {
  constructor(
    public readonly repository: CharacterStateRepository,
    private readonly settings: CampaignSettingsModuleDependencies["service"],
    private readonly events: Pick<EventBus, "record">,
    private readonly spells: SpellsModuleDependencies["service"],
    private readonly roll: DieRoller = rollDie,
  ) {}

  async stateOf(found: CharacterWithAsset, limits: StateLimits, db: AppDatabase): Promise<ResponseCharacterStateDto> {
    const rows = await this.repository.findByCharacterIds(db, [found.character.id]);
    return toCharacterStateResponse(rows.get(found.character.id), limits);
  }

  async assertMayChange(access: ContentAccess, found: CharacterWithAsset, command: ChangeCharacterStateDto | null, db: AppDatabase): Promise<void> {
    if (found.asset.status === "ARCHIVED") throw archivedConflict();

    if (access.isFullView) return;

    if (found.character.playerId !== access.viewer.actorId) {
      throw new ForbiddenError("Only the character's player and the game master change its state", { reason: "notOwner" });
    }

    const rights = await this.settings.playerRights(found.character.campaignId, db);
    if (!rights.changeHitPoints) {
      throw new ForbiddenError("Players don't change their characters' state in this campaign", { reason: "changeHitPoints" });
    }

    if (command?.action === "INSPIRATION" && command.active) {
      throw new ForbiddenError("Inspiration is given by the game master", { reason: "inspirationGrant" });
    }
  }

  /**
   * The command as the rules take it. Spells it names are loaded here: their level, concentration
   * and ritual tag. A spell a whole-list caster prepares anew must be one the campaign offers, on the
   * class's list and not above what the class casts (409 `notOnList`).
   */
  async commandOf(
    command: ChangeCharacterStateDto,
    resolved: ResolvedCharacter,
    access: ContentAccess,
    db: AppDatabase,
  ): Promise<StateCommand> {
    if (command.action !== "PREPARE_SPELL" && command.action !== "CAST_SPELL") return this.toCommand(command);

    const found = (await this.spells.findByAssetIds(db, [command.spellAssetId])).get(command.spellAssetId);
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
        db,
      );
      if (!check.allowed) throw new ConflictError("The class can't prepare this spell", { reason: "notOnList", reasons: check.reasons });
    }

    return { action: "PREPARE_SPELL", classKey: command.classKey, spell, prepared: command.prepared };
  }

  /** The command as the rules take it: a short rest's hit dice rolled here unless the player rolled. */
  private toCommand(command: Exclude<ChangeCharacterStateDto, { action: "PREPARE_SPELL" | "CAST_SPELL" }>): StateCommand {
    if (command.action !== "SHORT_REST") return command;

    return {
      action: "SHORT_REST",
      hitDice: command.hitDice.map((entry) => ({
        die: entry.die,
        rolls: entry.rolls ?? Array.from({ length: entry.count }, () => this.roll(dieFaces(entry.die))),
      })),
    };
  }

  /** Applies a command under the row's lock (created on the first change); for the action's transaction. */
  async apply(
    tx: AppDatabase,
    found: CharacterWithAsset,
    limits: StateLimits,
    command: StateCommand,
    actorId: string,
  ): Promise<{ row: CharacterStateRow; result: StateResult; hitPointChange: { current: number; temp: number } }> {
    if (await this.repository.isArchived(tx, found.asset.id)) throw archivedConflict();
    const locked = await this.repository.lockForChange(tx, { characterId: found.character.id, campaignId: found.character.campaignId });
    const { state, result } = applyStateCommand(locked.state, limits, command);
    const row = await this.repository.update(tx, { characterId: found.character.id, state, actorId });
    const fact = stateFactOf(command, state, limits);
    if (fact) await this.chronicle(tx, found, fact, actorId);
    const currentOf = (stored: StoredCharacterState) => Math.max(0, limits.maxHitPoints - stored.hitPointLoss);
    const hitPointChange = {
      current: currentOf(state) - currentOf(locked.state),
      temp: state.tempHitPoints - locked.state.tempHitPoints,
    };

    return { row, result, hitPointChange };
  }

  /**
   * A rest of several characters in one action (the group rest). Dead characters don't rest and
   * are left out; the others get the rest as on their own sheet, without spending hit dice.
   */
  async restAll(
    tx: AppDatabase,
    entries: readonly { found: CharacterWithAsset; limits: StateLimits }[],
    kind: "SHORT" | "LONG",
    actorId: string,
  ): Promise<{ rested: string[]; skipped: string[] }> {
    const rested: string[] = [];
    const skipped: string[] = [];
    const command: StateCommand = kind === "LONG" ? { action: "LONG_REST" } : { action: "SHORT_REST", hitDice: [] };

    // In id order, so two group rests at once lock the rows in the same order.
    for (const { found, limits } of [...entries].sort((a, b) => a.found.character.id.localeCompare(b.found.character.id))) {
      if (await this.repository.isArchived(tx, found.asset.id)) {
        skipped.push(found.character.id);
        continue;
      }
      const locked = await this.repository.lockForChange(tx, { characterId: found.character.id, campaignId: found.character.campaignId });
      if (locked.state.deathSaves.failures >= 3) {
        skipped.push(found.character.id);
        continue;
      }
      const { state } = applyStateCommand(locked.state, limits, command);
      await this.repository.update(tx, { characterId: found.character.id, state, actorId });
      const fact = stateFactOf(command, state, limits);
      if (fact) await this.chronicle(tx, found, fact, actorId);
      rested.push(found.character.id);
    }

    return { rested, skipped };
  }

  /** The change for the chronicle, in the outbox of its transaction (the state has no history). */
  private async chronicle(
    tx: AppDatabase,
    found: CharacterWithAsset,
    params: ChronicleFact["params"],
    actorId: string,
  ): Promise<void> {
    const event = chronicledEvent(
      CHRONICLED_EVENTS.characterStateChanged,
      found.character.campaignId,
      { kind: "CHARACTER", code: "character.state", params, subjectAssetId: found.asset.id, visibility: "PLAYERS" },
      { characterId: found.character.id },
    );
    await this.events.record(tx, [chronicledDomainEvent(event, actorId)]);
  }
}

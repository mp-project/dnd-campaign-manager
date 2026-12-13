import { randomInt } from "node:crypto";

import type { AppDatabase } from "#core/db/pool";
import { ConflictError, ForbiddenError } from "#core/error/http/index";
import type { ContentAccess } from "#src/modules/assets/index";
import type { CampaignSettingsModuleDependencies } from "#src/modules/campaign-settings/index";
import {
  applyStateCommand,
  dieFaces,
  type StateCommand,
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

  /** The command as the rules take it: a short rest's hit dice rolled here unless the player rolled. */
  toCommand(command: Exclude<ChangeCharacterStateDto, { action: "PREPARE_SPELL" | "CAST_SPELL" }>): StateCommand {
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
  ): Promise<{ row: CharacterStateRow; result: StateResult }> {
    if (await this.repository.isArchived(tx, found.asset.id)) throw archivedConflict();
    const locked = await this.repository.lockForChange(tx, { characterId: found.character.id, campaignId: found.character.campaignId });
    const { state, result } = applyStateCommand(locked.state, limits, command);
    const row = await this.repository.update(tx, { characterId: found.character.id, state, actorId });

    return { row, result };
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
      rested.push(found.character.id);
    }

    return { rested, skipped };
  }
}

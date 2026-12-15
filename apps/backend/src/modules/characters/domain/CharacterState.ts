import { ConflictError } from "#core/error/http/index";
import { CURRENCIES } from "#core/rules/vocabulary";

/**
 * The live state of a character as stored: what was lost or used, never the maxima (those come
 * from the sheet, so a level-up or a changed class never leaves a stored maximum behind).
 */
export type StoredCharacterState = {
  /** Hit points lost below the maximum (current = maximum − loss, at least 0). */
  hitPointLoss: number;
  tempHitPoints: number;
  /** Spent hit dice per die (`d8`: 2). */
  hitDiceSpent: Record<string, number>;
  deathSaves: { successes: number; failures: number; stable: boolean };
  conditions: string[];
  /** Exhaustion level 0..6. */
  exhaustion: number;
  inspiration: boolean;
  /** Spent uses per resource (`<feature asset id>:<resource key>`). */
  resourcesSpent: Record<string, number>;
  /** Spent slots per spell level (`"1"` … `"9"`) and of pact magic (`"PACT"`). */
  slotsSpent: Record<string, number>;
  /** Prepared spells (asset ids) per class key of the build; known and granted spells need none. */
  preparedSpells: Record<string, string[]>;
  /** The spell the character concentrates on, with the slot level it was cast at (0: a cantrip or ritual). */
  concentration: { spellAssetId: string; level: number } | null;
  /** Coins in the purse per currency (`GP`: 15); currencies without coins are left out. */
  coins: Record<string, number>;
};

export const EMPTY_CHARACTER_STATE: StoredCharacterState = {
  hitPointLoss: 0,
  tempHitPoints: 0,
  hitDiceSpent: {},
  deathSaves: { successes: 0, failures: 0, stable: false },
  conditions: [],
  exhaustion: 0,
  inspiration: false,
  resourcesSpent: {},
  slotsSpent: {},
  preparedSpells: {},
  concentration: null,
  coins: {},
};

/** A stored state as the current rules read it: fields added since it was written take their default. */
export function storedStateOf(value: Partial<StoredCharacterState> | null | undefined): StoredCharacterState {
  return { ...EMPTY_CHARACTER_STATE, ...(value ?? {}) };
}

/** Where a spell of the character comes from: chosen in the build, or given by a subclass or feat. */
export const SPELL_ORIGINS = ["CANTRIP", "KNOWN", "SPELLBOOK", "GRANTED"] as const;

export const DEATH_SAVE_RESULTS = ["SUCCESS", "FAILURE", "CRITICAL_SUCCESS", "CRITICAL_FAILURE"] as const;
export const REST_KINDS = ["SHORT", "LONG"] as const;
export const EXHAUSTION_MAX = 6;

/** What the sheet says the state is measured against. */
export type StateLimits = {
  maxHitPoints: number;
  constitutionModifier: number;
  hitDice: readonly { die: string; count: number }[];
  resources: readonly { id: string; featureAssetId: string; key: string; name: string; max: number; recovery: string }[];
  slots: readonly { level: number; max: number }[];
  pact: { level: number; max: number } | null;
  editionYear: number;
  /** How each casting class of the build prepares, with how many spells (null: no limit). */
  preparation: readonly { classKey: string; mode: string; max: number | null }[];
  /** The spells of the build and its grants (prepared ones of whole-list casters live in the state). */
  spells: readonly { spellAssetId: string; origin: (typeof SPELL_ORIGINS)[number]; classKey: string | null }[];
};

/** What the rules need of a spell a command names, loaded by the caller. */
export type CommandSpell = { spellAssetId: string; level: number; concentration: boolean; ritual: boolean };

/** One command at the table; amounts are deltas, so two people changing at once never conflict. */
export type StateCommand =
  | { action: "DAMAGE"; amount: number }
  | { action: "HEAL"; amount: number }
  | { action: "SET_TEMP_HIT_POINTS"; amount: number }
  | { action: "SET_HIT_POINTS"; current: number }
  | { action: "ADJUST_HIT_POINTS"; current: number; temp: number }
  | { action: "DEATH_SAVE"; result: (typeof DEATH_SAVE_RESULTS)[number] }
  | { action: "STABILIZE" }
  | { action: "CONDITION"; condition: string; active: boolean }
  | { action: "EXHAUSTION"; level: number }
  | { action: "INSPIRATION"; active: boolean }
  | { action: "USE_RESOURCE"; resourceId: string; amount: number }
  | { action: "USE_SPELL_SLOT"; slot: string; amount: number }
  | { action: "USE_HIT_DIE"; die: string; amount: number }
  | { action: "SHORT_REST"; hitDice: readonly { die: string; rolls: readonly number[] }[] }
  | { action: "LONG_REST" }
  | { action: "PREPARE_SPELL"; classKey: string; spell: CommandSpell; prepared: boolean }
  | { action: "CAST_SPELL"; spell: CommandSpell; slot: string | null }
  | { action: "END_CONCENTRATION" }
  | { action: "COINS"; changes: Partial<Record<string, number>> };

/** What a command did beyond the new state (the hit points a short rest healed, with its rolls). */
export type StateResult = { healed: number; rolls: { die: string; roll: number; total: number }[] } | null;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const dieFaces = (die: string) => Number(/(\d+)$/.exec(die)?.[1] ?? 0);
const NO_DEATH_SAVES = { successes: 0, failures: 0, stable: false };

function refused(reason: string, message: string): never {
  throw new ConflictError(message, { reason });
}

const currentOf = (state: StoredCharacterState, limits: StateLimits) => Math.max(0, limits.maxHitPoints - state.hitPointLoss);
const deadOf = (state: StoredCharacterState) => state.deathSaves.failures >= 3;

/** Damage: temporary hit points first; at 0 a hit is a failed death save, a big one kills at once. */
function damage(state: StoredCharacterState, limits: StateLimits, amount: number): StoredCharacterState {
  const absorbed = Math.min(state.tempHitPoints, amount);
  const rest = amount - absorbed;
  const current = currentOf(state, limits);
  const next = { ...state, tempHitPoints: state.tempHitPoints - absorbed };

  if (rest === 0) return next;
  if (deadOf(state)) return next;
  // No hit points yet (a character without a class): nothing to lose, and no massive damage.
  if (limits.maxHitPoints <= 0) return next;

  if (current === 0) {
    // Damage while down: a failed death save, or death when it reaches the maximum. A stable
    // character starts its death saves over with this failure.
    const before = state.deathSaves.stable ? NO_DEATH_SAVES : state.deathSaves;
    const failures = rest >= limits.maxHitPoints ? 3 : before.failures + 1;
    return { ...next, deathSaves: { successes: before.successes, failures: Math.min(3, failures), stable: false } };
  }

  if (rest < current) return { ...next, hitPointLoss: state.hitPointLoss + rest };

  // What is left after reaching 0 kills when it is at least the maximum (massive damage). Falling
  // unconscious ends concentration.
  const overflow = rest - current;
  return {
    ...next,
    concentration: null,
    hitPointLoss: limits.maxHitPoints,
    deathSaves: overflow >= limits.maxHitPoints ? { successes: 0, failures: 3, stable: false } : NO_DEATH_SAVES,
  };
}

function heal(state: StoredCharacterState, limits: StateLimits, amount: number): StoredCharacterState {
  if (deadOf(state)) refused("dead", "A dead character is not healed; set the hit points instead");
  const loss = Math.max(0, Math.min(state.hitPointLoss, limits.maxHitPoints) - amount);
  return { ...state, hitPointLoss: loss, deathSaves: loss < limits.maxHitPoints ? NO_DEATH_SAVES : state.deathSaves };
}

function spend(spent: Record<string, number>, key: string, amount: number, max: number): Record<string, number> {
  const value = clamp((spent[key] ?? 0) + amount, 0, max);
  const next = { ...spent };
  if (value === 0) delete next[key];
  else next[key] = value;
  return next;
}

/** Spent values of keys the sheet no longer has are dropped, so they never come back unseen. */
function refill(spent: Record<string, number>, keys: Iterable<string>): Record<string, number> {
  const next = { ...spent };
  for (const key of keys) delete next[key];
  return next;
}

function shortRest(
  state: StoredCharacterState,
  limits: StateLimits,
  hitDice: readonly { die: string; rolls: readonly number[] }[],
): { state: StoredCharacterState; result: StateResult } {
  if (deadOf(state) && hitDice.some((entry) => entry.rolls.length > 0)) refused("dead", "A dead character spends no hit dice");
  let hitDiceSpent = state.hitDiceSpent;
  const rolls: NonNullable<StateResult>["rolls"] = [];

  for (const entry of hitDice) {
    const total = limits.hitDice.find((die) => die.die === entry.die)?.count ?? 0;
    const left = total - (hitDiceSpent[entry.die] ?? 0);
    if (entry.rolls.length > left) refused("noHitDice", "Not that many hit dice are left");
    for (const roll of entry.rolls) {
      if (roll < 1 || roll > dieFaces(entry.die)) refused("roll", "A roll lies outside the die");
      rolls.push({ die: entry.die, roll, total: Math.max(0, roll + limits.constitutionModifier) });
    }
    hitDiceSpent = spend(hitDiceSpent, entry.die, entry.rolls.length, total);
  }

  const healed = rolls.reduce((sum, roll) => sum + roll.total, 0);
  const dead = deadOf(state);
  const loss = dead ? state.hitPointLoss : Math.max(0, Math.min(state.hitPointLoss, limits.maxHitPoints) - healed);

  return {
    state: {
      ...state,
      hitDiceSpent,
      hitPointLoss: loss,
      deathSaves: !dead && loss < limits.maxHitPoints ? NO_DEATH_SAVES : state.deathSaves,
      resourcesSpent: refill(
        state.resourcesSpent,
        limits.resources.filter((resource) => resource.recovery === "SHORT_REST").map((resource) => resource.id),
      ),
      slotsSpent: refill(state.slotsSpent, ["PACT"]),
    },
    result: { healed: dead ? 0 : Math.min(healed, state.hitPointLoss), rolls },
  };
}

/**
 * A long rest: full hit points, temporary ones gone, hit dice back (2014: half of them, at least
 * one; from 2024 all), one level of exhaustion less, every resource and slot back (dawn too).
 * A dead character stays dead.
 */
function longRest(state: StoredCharacterState, limits: StateLimits): StoredCharacterState {
  if (deadOf(state)) refused("dead", "A dead character doesn't rest");
  let hitDiceSpent: Record<string, number> = {};

  if (limits.editionYear < 2024) {
    const total = limits.hitDice.reduce((sum, die) => sum + die.count, 0);
    let regain = Math.max(1, Math.floor(total / 2));
    hitDiceSpent = { ...state.hitDiceSpent };
    // Larger dice first: they heal more.
    for (const die of [...limits.hitDice].sort((a, b) => dieFaces(b.die) - dieFaces(a.die))) {
      const back = Math.min(regain, hitDiceSpent[die.die] ?? 0);
      hitDiceSpent = spend(hitDiceSpent, die.die, -back, die.count);
      regain -= back;
    }
  }

  return {
    ...state,
    hitPointLoss: 0,
    tempHitPoints: 0,
    hitDiceSpent,
    deathSaves: NO_DEATH_SAVES,
    exhaustion: Math.max(0, state.exhaustion - 1),
    resourcesSpent: refill(
      state.resourcesSpent,
      limits.resources.filter((resource) => resource.recovery !== "MANUAL" && resource.recovery !== "NONE").map((resource) => resource.id),
    ),
    slotsSpent: {},
    concentration: null,
  };
}

/**
 * The prepared spells that still fit the build, per class: only classes that prepare, and of a
 * spellbook only spells still in the book. Entries left behind by a build change count for
 * nothing (not against the limit, not as ready) and are dropped with the next preparation.
 */
function currentPrepared(state: StoredCharacterState, limits: StateLimits): Record<string, string[]> {
  return Object.fromEntries(
    limits.preparation
      .filter((entry) => entry.mode !== "KNOWN")
      .map((entry): [string, string[]] => [
        entry.classKey,
        (state.preparedSpells[entry.classKey] ?? []).filter(
          (id) =>
            entry.mode !== "SPELLBOOK" ||
            limits.spells.some((spell) => spell.origin === "SPELLBOOK" && spell.classKey === entry.classKey && spell.spellAssetId === id),
        ),
      ])
      .filter(([, list]) => list.length > 0),
  );
}

/** Prepares a spell or takes it back; only for classes that prepare, within their number. */
function prepareSpell(
  state: StoredCharacterState,
  limits: StateLimits,
  command: Extract<StateCommand, { action: "PREPARE_SPELL" }>,
): StoredCharacterState {
  const preparation = limits.preparation.find((entry) => entry.classKey === command.classKey);
  if (!preparation) refused("unknownClass", "The character has no casting class with this key");
  if (preparation.mode === "KNOWN") refused("notPreparing", "This class knows its spells and prepares none");
  const current = currentPrepared(state, limits);
  const list = current[command.classKey] ?? [];
  const others = list.filter((id) => id !== command.spell.spellAssetId);

  if (!command.prepared) {
    const preparedSpells = { ...current, [command.classKey]: others };
    if (others.length === 0) delete preparedSpells[command.classKey];
    return { ...state, preparedSpells };
  }

  if (list.includes(command.spell.spellAssetId)) return state;
  if (command.spell.level === 0) refused("cantrip", "Cantrips are known, not prepared");
  if (
    preparation.mode === "SPELLBOOK" &&
    !limits.spells.some(
      (spell) => spell.origin === "SPELLBOOK" && spell.classKey === command.classKey && spell.spellAssetId === command.spell.spellAssetId,
    )
  ) {
    refused("notInSpellbook", "Only spells of the spellbook are prepared");
  }
  if (preparation.max !== null && list.length >= preparation.max) refused("preparedLimit", "No more spells can be prepared");
  return { ...state, preparedSpells: { ...current, [command.classKey]: [...list, command.spell.spellAssetId] } };
}

/**
 * Casts a spell the character has ready: a cantrip or a ritual without a slot, else with a slot of
 * at least the spell's level (pact slots at their level). A concentration spell replaces the one
 * concentrated on.
 */
function castSpell(
  state: StoredCharacterState,
  limits: StateLimits,
  command: Extract<StateCommand, { action: "CAST_SPELL" }>,
): StoredCharacterState {
  const { spell } = command;
  const owned = limits.spells.filter((entry) => entry.spellAssetId === spell.spellAssetId);
  const ready =
    owned.some((entry) => entry.origin !== "SPELLBOOK") ||
    Object.values(currentPrepared(state, limits)).some((list) => list.includes(spell.spellAssetId));
  const asRitual = command.slot === null && spell.level > 0;

  if (!ready && !(asRitual && spell.ritual && owned.length > 0)) refused("notCastable", "The character doesn't have this spell ready");
  if (deadOf(state)) refused("dead", "A dead character casts no spells");

  let slotsSpent = state.slotsSpent;
  let level = 0;

  if (command.slot === null) {
    if (spell.level > 0 && !spell.ritual) refused("slotNeeded", "The spell needs a spell slot");
  } else {
    if (spell.level === 0) refused("cantrip", "Cantrips take no spell slot");
    const slot =
      command.slot === "PACT" ? limits.pact : (limits.slots.find((entry) => String(entry.level) === command.slot) ?? null);
    if (!slot) refused("unknownSlot", "The character has no such spell slot");
    if (slot.level < spell.level) refused("slotTooLow", "The slot is below the spell's level");
    if ((state.slotsSpent[command.slot] ?? 0) >= slot.max) refused("noSlot", "No slot of this level is left");
    slotsSpent = spend(state.slotsSpent, command.slot, 1, slot.max);
    level = slot.level;
  }

  return {
    ...state,
    slotsSpent,
    concentration: spell.concentration ? { spellAssetId: spell.spellAssetId, level } : state.concentration,
  };
}

/** Applies one command; refuses (409 with `details.reason`) what can't be done. */
export function applyStateCommand(
  state: StoredCharacterState,
  limits: StateLimits,
  command: StateCommand,
): { state: StoredCharacterState; result: StateResult } {
  const done = (next: StoredCharacterState) => ({ state: next, result: null });

  switch (command.action) {
    case "DAMAGE":
      return done(damage(state, limits, command.amount));
    case "HEAL":
      return done(heal(state, limits, command.amount));
    case "SET_TEMP_HIT_POINTS":
      return done({ ...state, tempHitPoints: command.amount });
    case "SET_HIT_POINTS": {
      const current = clamp(command.current, 0, limits.maxHitPoints);
      // Set by hand (a revival, a correction): death saves start over.
      return done({ ...state, hitPointLoss: limits.maxHitPoints - current, deathSaves: NO_DEATH_SAVES });
    }
    case "ADJUST_HIT_POINTS": {
      const before = currentOf(state, limits);
      const current = clamp(before + command.current, 0, limits.maxHitPoints);

      if (current > before && deadOf(state)) refused("dead", "A dead character is not healed; set the hit points instead");
      const tempHitPoints = clamp(state.tempHitPoints + command.temp, 0, 9_999);
      // Back above 0: conscious again, as through healing. Otherwise the death saves stay.
      const deathSaves = before === 0 && current > 0 ? NO_DEATH_SAVES : state.deathSaves;

      return done({ ...state, hitPointLoss: limits.maxHitPoints - current, tempHitPoints, deathSaves });
    }
    case "DEATH_SAVE": {
      if (currentOf(state, limits) > 0 || deadOf(state) || state.deathSaves.stable) {
        refused("notDying", "Only a dying character makes death saving throws");
      }
      const { successes, failures } = state.deathSaves;
      // A natural 20 brings the character back with 1 hit point.
      if (command.result === "CRITICAL_SUCCESS") {
        return done({ ...state, hitPointLoss: Math.max(0, limits.maxHitPoints - 1), deathSaves: NO_DEATH_SAVES });
      }
      if (command.result === "SUCCESS") {
        // The third success stabilizes: the counts start over, as when stabilized by someone else.
        return done({
          ...state,
          deathSaves: successes + 1 >= 3 ? { successes: 0, failures: 0, stable: true } : { successes: successes + 1, failures, stable: false },
        });
      }
      // A natural 1 counts twice.
      const added = command.result === "CRITICAL_FAILURE" ? 2 : 1;
      return done({ ...state, deathSaves: { successes, failures: Math.min(3, failures + added), stable: false } });
    }
    case "STABILIZE":
      if (currentOf(state, limits) > 0 || deadOf(state)) refused("notDying", "Only a dying character is stabilized");
      return done({ ...state, deathSaves: { successes: 0, failures: 0, stable: true } });
    case "CONDITION": {
      const others = state.conditions.filter((condition) => condition !== command.condition);
      return done({ ...state, conditions: command.active ? [...others, command.condition].sort() : others });
    }
    case "EXHAUSTION":
      return done({ ...state, exhaustion: command.level });
    case "INSPIRATION":
      return done({ ...state, inspiration: command.active });
    case "COINS":
      return done({ ...state, coins: changeCoins(state.coins, command.changes) });
    case "USE_RESOURCE": {
      const resource = limits.resources.find((entry) => entry.id === command.resourceId);
      if (!resource) refused("unknownResource", "The character has no such resource");
      return done({ ...state, resourcesSpent: spend(state.resourcesSpent, resource.id, command.amount, resource.max) });
    }
    case "USE_SPELL_SLOT": {
      const max = command.slot === "PACT" ? limits.pact?.max : limits.slots.find((slot) => String(slot.level) === command.slot)?.max;
      if (!max) refused("unknownSlot", "The character has no such spell slot");
      return done({ ...state, slotsSpent: spend(state.slotsSpent, command.slot, command.amount, max) });
    }
    case "USE_HIT_DIE": {
      const total = limits.hitDice.find((die) => die.die === command.die)?.count;
      if (!total) refused("unknownHitDie", "The character has no such hit die");
      return done({ ...state, hitDiceSpent: spend(state.hitDiceSpent, command.die, command.amount, total) });
    }
    case "SHORT_REST":
      return shortRest(state, limits, command.hitDice);
    case "LONG_REST":
      return done(longRest(state, limits));
    case "PREPARE_SPELL":
      return done(prepareSpell(state, limits, command));
    case "CAST_SPELL":
      return done(castSpell(state, limits, command));
    case "END_CONCENTRATION":
      return done({ ...state, concentration: null });
  }
}

/** The state as the sheet shows it: every value against its maximum. */
/**
 * Coins in and out of the purse, every currency at once; nothing is changed into other coins, so
 * paying more of a currency than the purse holds is refused (409 `notEnoughCoins`).
 */
export function changeCoins(coins: Record<string, number>, changes: Partial<Record<string, number>>): Record<string, number> {
  const next = { ...coins };

  for (const [currency, change] of Object.entries(changes)) {
    const amount = (next[currency] ?? 0) + (change ?? 0);
    if (amount < 0) throw new ConflictError("The purse doesn't hold that many coins", { reason: "notEnoughCoins", currency });
    if (amount > COINS_MAX) refused("tooManyCoins", "The purse holds at most a million coins of a currency");
    if (amount === 0) delete next[currency];
    else next[currency] = amount;
  }

  return next;
}

/** Most coins of one currency a purse holds. */
export const COINS_MAX = 1_000_000;

export function stateViewOf(state: StoredCharacterState, limits: StateLimits) {
  const current = currentOf(state, limits);
  return {
    hitPoints: { current, max: limits.maxHitPoints, temp: state.tempHitPoints },
    hitDice: limits.hitDice.map((die) => ({ die: die.die, total: die.count, spent: Math.min(die.count, state.hitDiceSpent[die.die] ?? 0) })),
    deathSaves: {
      successes: state.deathSaves.successes,
      failures: state.deathSaves.failures,
      stable: state.deathSaves.stable,
      dying: current === 0 && limits.maxHitPoints > 0 && !deadOf(state) && !state.deathSaves.stable,
      dead: deadOf(state),
    },
    conditions: state.conditions,
    exhaustion: state.exhaustion,
    inspiration: state.inspiration,
    resources: limits.resources.map((resource) => ({ ...resource, spent: Math.min(resource.max, state.resourcesSpent[resource.id] ?? 0) })),
    spellSlots: limits.slots.map((slot) => ({ ...slot, spent: Math.min(slot.max, state.slotsSpent[String(slot.level)] ?? 0) })),
    pactSlots: limits.pact ? { ...limits.pact, spent: Math.min(limits.pact.max, state.slotsSpent.PACT ?? 0) } : null,
    // Only what still fits the build: classes that prepare, spellbook spells still in the book.
    preparedSpells: Object.entries(currentPrepared(state, limits)).flatMap(([classKey, list]) =>
      list.map((spellAssetId) => ({ classKey, spellAssetId })),
    ),
    concentration: state.concentration,
    coins: Object.fromEntries(CURRENCIES.map((currency) => [currency, state.coins[currency] ?? 0])) as Record<(typeof CURRENCIES)[number], number>,
  };
}

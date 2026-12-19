import type { ResolvedItem } from "#src/modules/items/index";

/** One item the character holds, with what it gives in its state (null: its definition no longer parses). */
export type InventoryItem = {
  instanceId: string;
  itemAssetId: string;
  name: string;
  quantity: number;
  equipped: boolean;
  /** Weight of one piece in pounds; null: not given. */
  weight: number | null;
  category: string;
  /** Two-handed die of a versatile weapon. */
  versatileDiceFaces: number | null;
  resolved: ResolvedItem | null;
};

type Totals = {
  modifiers: Record<string, number>;
  cappedModifiers: { stat: string; amount: number; maximumScore: number }[];
  baseValues: Record<string, number>;
  grants: { grantType: string; value: string }[];
  advantages: { mode: "ADVANTAGE" | "DISADVANTAGE"; on: string }[];
};

/** An attack with an equipped weapon, as the sheet lists it. Nothing is rolled. */
export type SheetAttack = {
  instanceId: string;
  /** Null (and the name the reader knows it by) for an item the reader hasn't identified. */
  itemAssetId: string | null;
  name: string | null;
  combatType: string | null;
  /** Null when a value it needs is missing. */
  attackBonus: number | null;
  proficient: boolean | null;
  damage: {
    dice: { count: number; faces: number } | null;
    fixed: number | null;
    bonus: number | null;
    damageType: string | null;
  };
  /** The die when wielded with two hands (versatile weapons). */
  versatileDiceFaces: number | null;
  properties: string[];
  mastery: string | null;
  range: { normal: number; long: number } | null;
};

/** A spell an item lets its holder cast, while the item is in the state it needs. */
export type SheetItemSpell = {
  instanceId: string;
  itemAssetId: string;
  spellAssetId: string;
  chargeCost: number;
  castAtLevel: number | null;
  saveDc: number | null;
  attackBonus: number | null;
  /** Enough charges are left for one cast. */
  available: boolean;
};

export type InventoryValues = {
  /** Passive effects of every item that works in its state, added up like features' effects. */
  totals: Totals;
  /** The armor class of the best worn armor and the bonus of the best shield. */
  armor: { armorClass: number | null; shieldBonus: number };
  /** Feet the worn armor takes off the speed (heavy armor without the strength it needs). */
  speedPenalty: number;
  attacks: SheetAttack[];
  itemSpells: SheetItemSpell[];
  /** Pounds carried and how much the character can carry (strength × 15). */
  carrying: { weight: number; capacity: number };
};

/** Speed lost in heavy armor without the strength score it asks for. */
const HEAVY_ARMOR_SPEED_PENALTY = 10;
/** Pounds a character carries per point of strength. */
const CARRYING_PER_STRENGTH = 15;

/** Effects of several items as one total: modifiers add up, the highest base value counts, grants once each. */
function addTotals(all: readonly Totals[]): Totals {
  const totals: Totals = { modifiers: {}, cappedModifiers: [], baseValues: {}, grants: [], advantages: [] };
  const grantKeys = new Set<string>();

  for (const part of all) {
    for (const [stat, amount] of Object.entries(part.modifiers)) totals.modifiers[stat] = (totals.modifiers[stat] ?? 0) + amount;
    totals.cappedModifiers.push(...part.cappedModifiers);
    for (const [stat, value] of Object.entries(part.baseValues)) totals.baseValues[stat] = Math.max(totals.baseValues[stat] ?? value, value);
    for (const grant of part.grants) {
      const key = `${grant.grantType}:${grant.value}`;
      if (grantKeys.has(key)) continue;
      grantKeys.add(key);
      totals.grants.push(grant);
    }
    totals.advantages.push(...part.advantages);
  }

  return totals;
}

/**
 * What the character's items add to its sheet: their effects, the armor class of worn armor and
 * shield, the attacks of equipped weapons, spells items let it cast, and the weight it carries.
 * Pure: the items come resolved for the character (`ItemsService.resolve`).
 */
export function inventoryValues(items: readonly InventoryItem[], input: { strength: number }): InventoryValues {
  const working = items.flatMap((item) => (item.resolved ? [{ ...item, resolved: item.resolved }] : []));
  const totals = addTotals(working.map((item) => item.resolved.totals));
  let armorClass: number | null = null;
  let shieldBonus = 0;
  let speedPenalty = 0;

  for (const { resolved } of working) {
    const armor = resolved.armor;
    if (!armor || !resolved.state.equipped) continue;

    if (armor.armorCategory === "SHIELD") {
      shieldBonus = Math.max(shieldBonus, armor.armorClassBonus ?? 0);
      continue;
    }

    if (armor.armorClass !== null) armorClass = Math.max(armorClass ?? armor.armorClass, armor.armorClass);
    if (armor.stealthDisadvantage) totals.advantages.push({ mode: "DISADVANTAGE", on: "skill.stealth" });
    if (armor.meetsStrengthRequirement === false) speedPenalty = HEAVY_ARMOR_SPEED_PENALTY;
  }

  const attacks = working.flatMap(({ resolved, ...item }): SheetAttack[] => {
    const weapon = resolved.weapon;
    if (!weapon || !item.equipped) return [];

    return [
      {
        instanceId: item.instanceId,
        itemAssetId: item.itemAssetId,
        name: item.name,
        combatType: weapon.combatType,
        attackBonus: weapon.attackBonus,
        proficient: weapon.proficient,
        damage: {
          dice: weapon.damage.dice,
          fixed: weapon.damage.fixed,
          bonus: weapon.damage.bonus,
          damageType: weapon.damage.damageType,
        },
        versatileDiceFaces: weapon.properties.includes("VERSATILE") ? item.versatileDiceFaces : null,
        properties: weapon.properties,
        mastery: weapon.mastery,
        range: weapon.range,
      },
    ];
  });

  const itemSpells = working.flatMap(({ resolved, ...item }) =>
    resolved.spells
      .filter((spell) => spell.active)
      .map((spell) => ({
        instanceId: item.instanceId,
        itemAssetId: item.itemAssetId,
        spellAssetId: spell.spellAssetId,
        chargeCost: spell.chargeCost,
        castAtLevel: spell.castAtLevel,
        saveDc: spell.saveDc,
        attackBonus: spell.attackBonus,
        available: spell.available,
      })),
  );

  const weight = items.reduce((sum, item) => sum + (item.weight ?? 0) * item.quantity, 0);

  return {
    totals,
    armor: { armorClass, shieldBonus },
    speedPenalty,
    attacks,
    itemSpells,
    carrying: { weight: Math.round(weight * 100) / 100, capacity: input.strength * CARRYING_PER_STRENGTH },
  };
}

/** The attacks with what effects add to attack and damage rolls of their kind of weapon. */
export function withAttackBonuses(
  attacks: readonly SheetAttack[],
  bonuses: { attack: Record<"MELEE" | "RANGED", number>; damage: Record<"MELEE" | "RANGED", number> },
): SheetAttack[] {
  return attacks.map((attack) => {
    const kind = attack.combatType === "RANGED" ? "RANGED" : "MELEE";

    return {
      ...attack,
      attackBonus: attack.attackBonus === null ? null : attack.attackBonus + bonuses.attack[kind],
      damage: { ...attack.damage, bonus: attack.damage.bonus === null ? null : attack.damage.bonus + bonuses.damage[kind] },
    };
  });
}

/** Feature totals and item totals as one, for the sheet. */
export function withItemTotals(features: Totals, items: Totals): Totals {
  return addTotals([features, items]);
}

/** Codes the items module reads proficiencies by, from the sheet's training codes (`simple` → `simple-weapons`). */
const TRAINING_CODES: Record<string, string> = {
  light: "light-armor",
  medium: "medium-armor",
  heavy: "heavy-armor",
  shield: "shields",
  simple: "simple-weapons",
  martial: "martial-weapons",
};

/**
 * The proficiencies an item calculation reads: weapon and armor trainings in the items module's
 * codes, item codes and item assets (a proficiency in one weapon), from the sheet and from grants
 * of effects (`weapon.martial`, `armor.light`).
 */
export function itemProficienciesOf(input: {
  armor: readonly { code: string | null; assetId: string | null }[];
  weapons: readonly { code: string | null; assetId: string | null }[];
  grants: readonly { grantType: string; value: string }[];
}): string[] {
  const codes = new Set<string>();

  for (const entry of [...input.armor, ...input.weapons]) {
    if (entry.code) codes.add(TRAINING_CODES[entry.code] ?? entry.code);
    if (entry.assetId) codes.add(entry.assetId);
  }

  for (const grant of input.grants) {
    if (grant.grantType !== "PROFICIENCY") continue;
    const [group, code] = grant.value.split(".");
    if ((group === "weapon" || group === "armor") && code) codes.add(TRAINING_CODES[code] ?? code);
  }

  return [...codes];
}

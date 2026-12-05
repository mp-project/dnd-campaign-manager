import type { FullItem } from "./api";
import { ABILITIES, DAMAGE_TYPES } from "./model";

/**
 * The parts of an item beyond its columns, as the editor's form holds them: effects as templates
 * with fields (numbers as typed text), granted features with their bindings, spells the item casts,
 * the recharge of its charges and the mind of a sentient item. `partsOf` reads them from an item,
 * `partValuesOf` turns them back into what the API takes, `checkParts` applies the API's rules.
 *
 * Effects the templates can't show (a condition, a formula with variables, a resource) stay as they
 * are stored (`kept`): they can be removed, not changed here.
 */

type Effect = FullItem["effects"][number];
type Grant = FullItem["featureGrants"][number];
type Spell = FullItem["spells"][number];
type Recharge = NonNullable<FullItem["recharge"]>;
type Sentience = NonNullable<FullItem["sentience"]>;
type Payload = Effect["payload"];

export const EFFECT_ACTIVATIONS = ["CARRIED", "EQUIPPED", "ATTUNED", "ON_USE"] as const;
export const PASSIVE_ACTIVATIONS = ["CARRIED", "EQUIPPED", "ATTUNED"] as const;
type EffectActivation = (typeof EFFECT_ACTIVATIONS)[number];
type PassiveActivation = (typeof PASSIVE_ACTIVATIONS)[number];

export const EFFECT_TYPES = ["MODIFIER", "BASE_VALUE", "ADVANTAGE", "GRANT", "HEAL", "DAMAGE", "MOVEMENT", "INFORMATION"] as const;
export type EffectType = (typeof EFFECT_TYPES)[number];
/** What happens only when the item is used; the others work while it is carried, worn or attuned. */
export const ON_USE_TYPES: ReadonlySet<EffectType> = new Set(["HEAL", "DAMAGE"]);

/**
 * The values effects change, as keys the rules read (`ac`, `ability.str` …). Labels come from
 * `statLabel`. Values stored under other keys show as they are.
 */
export const MODIFIER_STATS = [
  "ac",
  "attack",
  "damage",
  "spell.attack",
  "spell.dc",
  "save.all",
  ...ABILITIES.map((ability) => `save.${ability}`),
  ...ABILITIES.map((ability) => `ability.${ability}`),
  "initiative",
  "speed",
  "hp.max",
] as const;
export const BASE_VALUE_STATS = [...ABILITIES.map((ability) => `ability.${ability}`), "ac", "speed"] as const;
export const ADVANTAGE_TARGETS = [
  "attack",
  "initiative",
  "concentration",
  "save.all",
  ...ABILITIES.map((ability) => `save.${ability}`),
  ...ABILITIES.map((ability) => `check.${ability}`),
] as const;
export const GRANT_TYPES = ["RESISTANCE", "IMMUNITY", "VULNERABILITY", "CONDITION_IMMUNITY", "SENSE", "LANGUAGE", "PROFICIENCY"] as const;
type GrantType = (typeof GRANT_TYPES)[number];
export const CONDITIONS = [
  "BLINDED",
  "CHARMED",
  "DEAFENED",
  "EXHAUSTION",
  "FRIGHTENED",
  "GRAPPLED",
  "INCAPACITATED",
  "INVISIBLE",
  "PARALYZED",
  "PETRIFIED",
  "POISONED",
  "PRONE",
  "RESTRAINED",
  "STUNNED",
  "UNCONSCIOUS",
] as const;
export const SENSES = ["DARKVISION", "BLINDSIGHT", "TREMORSENSE", "TRUESIGHT"] as const;
export const MOVEMENT_MODES = ["WALK", "FLY", "SWIM", "CLIMB", "BURROW"] as const;
export const GRANT_OPERATIONS = ["GRANT", "UPGRADE", "REPLACE"] as const;
export const RECHARGE_TIMINGS = ["DAWN", "DUSK", "SHORT_REST", "LONG_REST", "SPECIAL"] as const;
export const REGAIN_TYPES = ["ALL", "DICE", "FIXED"] as const;
/** Context values a feature parameter may take from the actor, as the API allows them. */
export const BINDING_CONTEXT_KEYS = [
  "level.character",
  "proficiencyBonus",
  ...ABILITIES.flatMap((ability) => [`ability.${ability}`, `ability.${ability}.modifier`]),
] as const;

const DAMAGE_TYPE_SET = new Set<string>(DAMAGE_TYPES);

export type EffectRow = {
  key: string;
  label: string;
  activation: EffectActivation;
  chargeCost: string;
  type: EffectType;
  /** MODIFIER, BASE_VALUE: the value changed; ADVANTAGE: what is rolled. */
  stat: string;
  /** MODIFIER amount, BASE_VALUE value, MOVEMENT distance, HEAL/DAMAGE flat part. */
  amount: string;
  mode: "ADVANTAGE" | "DISADVANTAGE";
  grantType: GrantType;
  /** GRANT: damage type, condition, sense or free text. */
  grantValue: string;
  /** SENSE: its range. */
  senseRange: string;
  diceCount: string;
  diceFaces: string;
  damageType: string;
  movementMode: string;
  message: string;
  /** An effect the templates can't show, kept as stored. */
  kept: Effect | null;
};

export type BindingRow = {
  parameterKey: string;
  source: "STATIC" | "CONTEXT";
  /** How the static value is typed: a number, a switch, text, or a value kept as stored. */
  kind: "NUMBER" | "BOOLEAN" | "TEXT" | "RAW";
  text: string;
  flag: boolean;
  raw: unknown;
  contextKey: string;
};

export type GrantRow = {
  key: string;
  featureAssetId: string | null;
  operation: (typeof GRANT_OPERATIONS)[number];
  targetFeatureAssetId: string | null;
  activation: PassiveActivation;
  bindings: BindingRow[];
};

export type SpellRow = {
  key: string;
  spellAssetId: string | null;
  chargeCost: string;
  castAtLevel: string;
  saveDc: string;
  attackBonus: string;
  activation: PassiveActivation;
};

type RechargeForm = {
  enabled: boolean;
  timing: (typeof RECHARGE_TIMINGS)[number];
  regain: (typeof REGAIN_TYPES)[number];
  count: string;
  faces: string;
  bonus: string;
  amount: string;
  note: string;
};

type SentienceForm = {
  enabled: boolean;
  intelligence: string;
  wisdom: string;
  charisma: string;
  alignment: string;
  communication: string;
  senses: string;
  personality: string;
  purpose: string;
  conflict: string;
};

export type ItemPartsForm = {
  effects: EffectRow[];
  featureGrants: GrantRow[];
  spells: SpellRow[];
  recharge: RechargeForm;
  sentience: SentienceForm;
};

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const constant = (value: number) => ({ type: "CONST" as const, value });
/** The number of a constant expression; null for a formula. */
function constOf(expression: unknown): number | null {
  const node = expression as { type?: unknown; value?: unknown } | undefined;
  return node?.type === "CONST" && typeof node.value === "number" ? node.value : null;
}

/** A new effect of the type: fields of the others empty, activation fitting the type. */
export function blankEffect(key: string, type: EffectType = "MODIFIER"): EffectRow {
  return {
    key,
    label: "",
    activation: ON_USE_TYPES.has(type) ? "ON_USE" : "EQUIPPED",
    chargeCost: "0",
    type,
    stat: type === "BASE_VALUE" ? "ability.str" : type === "ADVANTAGE" ? "save.all" : "ac",
    amount: type === "MODIFIER" ? "1" : "",
    mode: "ADVANTAGE",
    grantType: "RESISTANCE",
    grantValue: "",
    senseRange: "60",
    diceCount: type === "HEAL" || type === "DAMAGE" ? "1" : "",
    diceFaces: "",
    damageType: "",
    movementMode: "FLY",
    message: "",
    kept: null,
  };
}

/** A stored effect as a template row, or kept as it is when the templates can't show it. */
function effectRowOf(effect: Effect): EffectRow {
  const row: EffectRow = {
    ...blankEffect(effect.key, "INFORMATION"),
    label: effect.label ?? "",
    activation: effect.activation,
    chargeCost: String(effect.chargeCost),
  };
  const keep = (): EffectRow => ({ ...row, kept: effect });
  if (effect.condition !== null) return keep();
  const payload = effect.payload;
  switch (payload.type) {
    case "MODIFIER":
    case "BASE_VALUE": {
      const value = constOf(payload.type === "MODIFIER" ? payload.amount : payload.value);
      return value === null ? keep() : { ...row, type: payload.type, stat: payload.stat, amount: String(value) };
    }
    case "ADVANTAGE":
      return { ...row, type: "ADVANTAGE", mode: payload.mode, stat: payload.on };
    case "GRANT": {
      if (payload.grantType === "SENSE") {
        const [sense, range] = payload.value.split(":");
        return { ...row, type: "GRANT", grantType: "SENSE", grantValue: sense ?? "", senseRange: range ?? "" };
      }
      if (!(GRANT_TYPES as readonly string[]).includes(payload.grantType)) return keep();
      return { ...row, type: "GRANT", grantType: payload.grantType as GrantType, grantValue: payload.value };
    }
    case "HEAL":
    case "DAMAGE": {
      const dice = payload.dice as { count?: unknown; faces?: number; ref?: string } | undefined;
      const count = dice ? constOf(dice.count) : null;
      const amount = payload.amount === undefined ? null : constOf(payload.amount);
      if ((dice && (dice.ref !== undefined || count === null)) || (payload.amount !== undefined && amount === null)) return keep();
      return {
        ...row,
        type: payload.type,
        diceCount: dice ? String(count) : "",
        diceFaces: dice ? String(dice.faces) : "",
        amount: text(amount),
        damageType: payload.type === "DAMAGE" ? payload.damageType : "",
      };
    }
    case "MOVEMENT": {
      const distance = constOf(payload.distance);
      return distance === null ? keep() : { ...row, type: "MOVEMENT", movementMode: payload.mode, amount: String(distance) };
    }
    case "INFORMATION":
      return { ...row, type: "INFORMATION", message: payload.message };
    default:
      return keep();
  }
}

function bindingRowOf(binding: Grant["bindings"][number]): BindingRow {
  const value = binding.staticValue;
  return {
    parameterKey: binding.parameterKey,
    source: binding.bindingSource,
    kind: typeof value === "number" ? "NUMBER" : typeof value === "boolean" ? "BOOLEAN" : typeof value === "string" ? "TEXT" : "RAW",
    text: typeof value === "number" || typeof value === "string" ? String(value) : "",
    flag: value === true,
    raw: value,
    contextKey: binding.contextKey ?? "",
  };
}

function blankRecharge(): RechargeForm {
  return { enabled: false, timing: "DAWN", regain: "DICE", count: "1", faces: "6", bonus: "0", amount: "", note: "" };
}

function blankSentience(): SentienceForm {
  return {
    enabled: false,
    intelligence: "10",
    wisdom: "10",
    charisma: "10",
    alignment: "",
    communication: "",
    senses: "",
    personality: "",
    purpose: "",
    conflict: "",
  };
}

export function blankParts(): ItemPartsForm {
  return { effects: [], featureGrants: [], spells: [], recharge: blankRecharge(), sentience: blankSentience() };
}

const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) =>
  [...entries].sort((a, b) => a.displayOrder - b.displayOrder);

export function partsOf(item: FullItem): ItemPartsForm {
  const recharge = item.recharge;
  const sentience = item.sentience;
  return {
    effects: byOrder(item.effects).map(effectRowOf),
    featureGrants: byOrder(item.featureGrants).map((grant) => ({
      key: grant.key,
      featureAssetId: grant.featureAssetId,
      operation: grant.operation,
      targetFeatureAssetId: grant.targetFeatureAssetId,
      activation: grant.activation,
      bindings: grant.bindings.map(bindingRowOf),
    })),
    spells: byOrder(item.spells).map((spell) => ({
      key: spell.key,
      spellAssetId: spell.spellAssetId,
      chargeCost: String(spell.chargeCost),
      castAtLevel: text(spell.castAtLevel),
      saveDc: text(spell.saveDc),
      attackBonus: text(spell.attackBonus),
      activation: spell.activation,
    })),
    recharge: recharge
      ? {
          enabled: true,
          timing: recharge.timing,
          regain: recharge.regain.type,
          count: recharge.regain.type === "DICE" ? String(recharge.regain.count) : "1",
          faces: recharge.regain.type === "DICE" ? String(recharge.regain.faces) : "6",
          bonus: recharge.regain.type === "DICE" ? String(recharge.regain.bonus) : "0",
          amount: recharge.regain.type === "FIXED" ? String(recharge.regain.amount) : "",
          note: recharge.note ?? "",
        }
      : blankRecharge(),
    sentience: sentience
      ? {
          enabled: true,
          intelligence: String(sentience.intelligence),
          wisdom: String(sentience.wisdom),
          charisma: String(sentience.charisma),
          alignment: sentience.alignment ?? "",
          communication: sentience.communication,
          senses: sentience.senses,
          personality: sentience.personality ?? "",
          purpose: sentience.purpose ?? "",
          conflict: sentience.conflict ?? "",
        }
      : blankSentience(),
  };
}

/** A typed number, or null for an empty field (NaN for something that isn't one). */
export function numberOf(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  return trimmed === "" ? null : Number(trimmed);
}

function payloadOf(row: EffectRow): Payload {
  const amount = numberOf(row.amount);
  switch (row.type) {
    case "MODIFIER":
      return { type: "MODIFIER", stat: row.stat, amount: constant(amount ?? 0) };
    case "BASE_VALUE":
      return { type: "BASE_VALUE", stat: row.stat, value: constant(amount ?? 0) };
    case "ADVANTAGE":
      return { type: "ADVANTAGE", mode: row.mode, on: row.stat };
    case "GRANT":
      return {
        type: "GRANT",
        grantType: row.grantType,
        value: row.grantType === "SENSE" ? `${row.grantValue}:${numberOf(row.senseRange) ?? 0}` : row.grantValue.trim(),
      };
    case "HEAL":
    case "DAMAGE": {
      const count = numberOf(row.diceCount);
      const roll = {
        ...(count !== null && row.diceFaces ? { dice: { count: constant(count), faces: Number(row.diceFaces) } } : {}),
        ...(amount !== null ? { amount: constant(amount) } : {}),
      };
      return (row.type === "DAMAGE" ? { type: "DAMAGE", damageType: row.damageType, ...roll } : { type: "HEAL", ...roll }) as Payload;
    }
    case "MOVEMENT":
      return { type: "MOVEMENT", mode: row.movementMode, distance: constant(amount ?? 0) };
    case "INFORMATION":
      return { type: "INFORMATION", message: row.message.trim() };
  }
}

function bindingOf(row: BindingRow): Grant["bindings"][number] {
  if (row.source === "CONTEXT") {
    return { parameterKey: row.parameterKey, bindingSource: "CONTEXT", staticValue: null, contextKey: row.contextKey || null };
  }
  const value =
    row.kind === "RAW" ? row.raw : row.kind === "BOOLEAN" ? row.flag : row.kind === "NUMBER" ? numberOf(row.text) : row.text.trim();
  return { parameterKey: row.parameterKey, bindingSource: "STATIC", staticValue: (value ?? null) as never, contextKey: null };
}

/**
 * What the parts stand for, as the API takes them. A recharge only for items with charges, a mind
 * only for magical ones; entries are ordered as listed.
 */
export function partValuesOf(parts: ItemPartsForm, item: { magical: boolean; charged: boolean }) {
  const { recharge, sentience } = parts;
  const optional = (value: string) => value.trim() || null;
  return {
    effects: parts.effects.map((row, index): Effect =>
      row.kept
        ? { ...row.kept, displayOrder: index }
        : {
            key: row.key,
            label: optional(row.label),
            activation: row.activation,
            chargeCost: row.activation === "ON_USE" ? (numberOf(row.chargeCost) ?? 0) : 0,
            condition: null,
            payload: payloadOf(row),
            displayOrder: index,
          },
    ),
    featureGrants: parts.featureGrants.map(
      (row, index): Grant => ({
        key: row.key,
        featureAssetId: row.featureAssetId ?? "",
        operation: row.operation,
        targetFeatureAssetId: row.operation === "GRANT" ? null : row.targetFeatureAssetId,
        activation: row.activation,
        displayOrder: index,
        bindings: row.bindings.map(bindingOf),
      }),
    ),
    spells: parts.spells.map(
      (row, index): Spell => ({
        key: row.key,
        spellAssetId: row.spellAssetId ?? "",
        chargeCost: numberOf(row.chargeCost) ?? 0,
        castAtLevel: numberOf(row.castAtLevel),
        saveDc: numberOf(row.saveDc),
        attackBonus: numberOf(row.attackBonus),
        activation: row.activation,
        displayOrder: index,
      }),
    ),
    recharge:
      item.charged && recharge.enabled
        ? ({
            timing: recharge.timing,
            regain:
              recharge.regain === "ALL"
                ? { type: "ALL" }
                : recharge.regain === "DICE"
                  ? { type: "DICE", count: numberOf(recharge.count) ?? 0, faces: Number(recharge.faces), bonus: numberOf(recharge.bonus) ?? 0 }
                  : { type: "FIXED", amount: numberOf(recharge.amount) ?? 0 },
            note: optional(recharge.note),
          } as Recharge)
        : null,
    sentience:
      item.magical && sentience.enabled
        ? ({
            intelligence: numberOf(sentience.intelligence) ?? 0,
            wisdom: numberOf(sentience.wisdom) ?? 0,
            charisma: numberOf(sentience.charisma) ?? 0,
            alignment: optional(sentience.alignment),
            communication: sentience.communication.trim(),
            senses: sentience.senses.trim(),
            personality: optional(sentience.personality),
            purpose: optional(sentience.purpose),
            conflict: optional(sentience.conflict),
          } as Sentience)
        : null,
  };
}

/** A key not used by the rows yet: `<prefix>_<n>`. */
export function freeKey(prefix: string, rows: readonly { key: string }[]): string {
  const used = new Set(rows.map((row) => row.key));
  let index = rows.length + 1;
  while (used.has(`${prefix}_${index}`)) index += 1;
  return `${prefix}_${index}`;
}

/** Message keys of the checks; the editor translates them (with `min`/`max` where given). */
export type PartIssue = {
  key: "required" | "range" | "tooLong" | "attunedOnly" | "noCharges" | "rollNeeded" | "selfTarget" | "number";
  params?: Record<string, number>;
};

/**
 * The API's rules for the parts, as issues by path (`effects.0.amount`): the field of a row that
 * breaks one. `item` names what the columns allow: attunement, charges, magic.
 */
export function checkParts(
  parts: ItemPartsForm,
  item: { attunable: boolean; chargesMaximum: number | null; magical: boolean },
): Map<string, PartIssue> {
  const issues = new Map<string, PartIssue>();
  const add = (path: string, issue: PartIssue) => {
    if (!issues.has(path)) issues.set(path, issue);
  };
  const required: PartIssue = { key: "required" };
  const whole = (path: string, value: string, min: number, max: number, need = false) => {
    const number = numberOf(value);
    if (number === null) {
      if (need) add(path, required);
    } else if (!Number.isInteger(number) || number < min || number > max) {
      add(path, { key: "range", params: { min, max } });
    }
  };
  const tooLong = (path: string, value: string, max: number, need = false) => {
    if (need && !value.trim()) add(path, required);
    else if (value.trim().length > max) add(path, { key: "tooLong", params: { max } });
  };
  const attuned = (path: string, activation: string) => {
    if (activation === "ATTUNED" && !item.attunable) add(path, { key: "attunedOnly" });
  };
  const charges = (path: string, value: string) => {
    const cost = numberOf(value) ?? 0;
    if (cost > 0 && item.chargesMaximum === null) add(path, { key: "noCharges" });
    else whole(path, value, 0, item.chargesMaximum ?? 1000);
  };

  parts.effects.forEach((row, index) => {
    const at = (field: string) => `effects.${index}.${field}`;
    attuned(at("activation"), row.activation);
    if (row.kept) return;
    tooLong(at("label"), row.label, 160);
    if (row.activation === "ON_USE") charges(at("chargeCost"), row.chargeCost);
    switch (row.type) {
      case "MODIFIER":
        whole(at("amount"), row.amount, -100, 100, true);
        break;
      case "BASE_VALUE":
        whole(at("amount"), row.amount, 0, 100, true);
        break;
      case "MOVEMENT":
        whole(at("amount"), row.amount, 1, 10_000, true);
        break;
      case "GRANT":
        if (row.grantType === "SENSE") {
          if (!row.grantValue) add(at("grantValue"), required);
          whole(at("senseRange"), row.senseRange, 1, 10_000, true);
        } else if (row.grantType === "RESISTANCE" || row.grantType === "IMMUNITY" || row.grantType === "VULNERABILITY") {
          if (!DAMAGE_TYPE_SET.has(row.grantValue)) add(at("grantValue"), required);
        } else {
          tooLong(at("grantValue"), row.grantValue, 200, true);
        }
        break;
      case "HEAL":
      case "DAMAGE": {
        const hasDice = row.diceCount.trim() !== "" || row.diceFaces !== "";
        if (hasDice) {
          whole(at("diceCount"), row.diceCount, 1, 20, true);
          if (!row.diceFaces) add(at("diceFaces"), required);
        }
        whole(at("amount"), row.amount, 0, 1_000);
        if (!hasDice && !row.amount.trim()) add(at("diceCount"), { key: "rollNeeded" });
        if (row.type === "DAMAGE" && !row.damageType) add(at("damageType"), required);
        break;
      }
      case "INFORMATION":
        tooLong(at("message"), row.message, 2_000, true);
        break;
      default:
        break;
    }
  });

  parts.featureGrants.forEach((row, index) => {
    const at = (field: string) => `featureGrants.${index}.${field}`;
    if (!row.featureAssetId) add(at("featureAssetId"), required);
    if (row.operation !== "GRANT") {
      if (!row.targetFeatureAssetId) add(at("targetFeatureAssetId"), required);
      else if (row.targetFeatureAssetId === row.featureAssetId) add(at("targetFeatureAssetId"), { key: "selfTarget" });
    }
    attuned(at("activation"), row.activation);
    row.bindings.forEach((binding, bindingIndex) => {
      const path = at(`bindings.${bindingIndex}`);
      if (binding.source === "CONTEXT") {
        if (!binding.contextKey) add(path, required);
      } else if (binding.kind === "NUMBER") {
        const number = numberOf(binding.text);
        if (number === null) add(path, required);
        else if (Number.isNaN(number)) add(path, { key: "number" });
      } else if (binding.kind === "TEXT") {
        tooLong(path, binding.text, 200, true);
      }
    });
  });

  parts.spells.forEach((row, index) => {
    const at = (field: string) => `spells.${index}.${field}`;
    if (!row.spellAssetId) add(at("spellAssetId"), required);
    charges(at("chargeCost"), row.chargeCost);
    whole(at("castAtLevel"), row.castAtLevel, 1, 9);
    whole(at("saveDc"), row.saveDc, 1, 40);
    whole(at("attackBonus"), row.attackBonus, -10, 40);
    attuned(at("activation"), row.activation);
  });

  if (parts.recharge.enabled && item.chargesMaximum !== null) {
    const recharge = parts.recharge;
    if (recharge.regain === "DICE") {
      whole("recharge.count", recharge.count, 1, 20, true);
      if (!recharge.faces) add("recharge.faces", required);
      whole("recharge.bonus", recharge.bonus, 0, 100);
    }
    if (recharge.regain === "FIXED") whole("recharge.amount", recharge.amount, 1, item.chargesMaximum, true);
    tooLong("recharge.note", recharge.note, 2_000);
  }

  if (parts.sentience.enabled && item.magical) {
    const sentience = parts.sentience;
    for (const score of ["intelligence", "wisdom", "charisma"] as const) whole(`sentience.${score}`, sentience[score], 1, 30, true);
    tooLong("sentience.alignment", sentience.alignment, 60);
    tooLong("sentience.communication", sentience.communication, 2_000, true);
    tooLong("sentience.senses", sentience.senses, 2_000, true);
    for (const field of ["personality", "purpose", "conflict"] as const) tooLong(`sentience.${field}`, sentience[field], 2_000);
  }

  return issues;
}

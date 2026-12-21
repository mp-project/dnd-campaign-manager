import { DIE_FACES, isAbilityScore } from "@/core/rules/vocabulary";
import { freeKey, numberOf } from "@/core/ui/formRows";

import type { FullFeature } from "./api";
import { CONTEXT_VARIABLES, checkFormula, type FormulaIssue, parseFormula, printFormula } from "./formula";

/**
 * The rule parts of a feature as its editor's form holds them, and back: parameters (what content
 * granting the feature binds), choices, resources, scaling tables, activations, effects and the
 * features it upgrades or replaces. Numbers and formulas are typed text (`formula.ts`); keys that
 * formulas name (`param.<key>`, `scale.<key>`, `resource.<key>.max`) are typed, the others are
 * made up. Effects the templates can't show (a condition, an unknown kind) stay as stored (`kept`):
 * they can be removed, not changed here. `checkParts` mirrors the API's rules at the fields.
 */

type Graph = Pick<FullFeature, "parameters" | "choices" | "resources" | "scalingTracks" | "activations" | "effects" | "supersedes">;
type Effect = Graph["effects"][number];
type Payload = Effect["payload"];
type Expression = FullFeature["resources"][number]["maximumExpression"];

export const PARAMETER_TYPES = ["INTEGER", "DECIMAL", "BOOLEAN", "DIE", "DISTANCE", "TEXT", "ASSET_REF"] as const;
export const TRACK_TYPES = ["INTEGER", "DECIMAL", "DIE", "DISTANCE", "TEXT"] as const;
export const SCALE_BY = ["CHARACTER_LEVEL", "CLASS_LEVEL", "SOURCE_LEVEL"] as const;
export const FEATURE_CHOICE_TYPES = ["OPTION", "ASSET", "PROFICIENCY", "LANGUAGE", "ABILITY", "OTHER"] as const;
/** Content a choice of the kind "from the compendium" may offer. */
export const FEATURE_CHOICE_ASSET_TYPES = ["FEATURE", "SPELL", "FEAT", "ITEM"] as const;
export const RECOVERIES = ["SHORT_REST", "LONG_REST", "DAWN", "MANUAL", "NONE"] as const;
export const ACTIVATION_TYPES = ["ACTION", "BONUS_ACTION", "REACTION", "FREE", "PASSIVE"] as const;
export const COST_TYPES = ["RESOURCE", "SPELL_SLOT", "ITEM", "OTHER"] as const;
export const DURATION_UNITS = ["INSTANT", "ROUND", "MINUTE", "HOUR", "DAY", "UNTIL_SHORT_REST", "UNTIL_LONG_REST", "PERMANENT", "SPECIAL"] as const;
/** Units whose duration has a number. */
export const COUNTED_DURATIONS: ReadonlySet<string> = new Set(["ROUND", "MINUTE", "HOUR", "DAY"]);
export const SUPERSEDE_MODES = ["UPGRADE", "REPLACE"] as const;
export const EFFECT_TYPES = ["MODIFIER", "BASE_VALUE", "ADVANTAGE", "GRANT", "RESOURCE", "HEAL", "DAMAGE", "MOVEMENT", "INFORMATION"] as const;
export const GRANT_TYPES = ["RESISTANCE", "IMMUNITY", "VULNERABILITY", "CONDITION_IMMUNITY", "SENSE", "LANGUAGE", "PROFICIENCY", "ITEM_PROFICIENCY", "SPELL"] as const;
/** Grants whose value is content instead of a code, with the kind it is chosen from. */
export const CONTENT_GRANTS: Readonly<Partial<Record<(typeof GRANT_TYPES)[number], "SPELL" | "ITEM">>> = { SPELL: "SPELL", ITEM_PROFICIENCY: "ITEM" };
export const DISTANCE_UNITS = ["ft", "m"] as const;

const PART_MAX = 50;
const SUPERSEDES_MAX = 20;
const KEY_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;

export type ParameterType = (typeof PARAMETER_TYPES)[number];
export type TrackType = (typeof TRACK_TYPES)[number];
export type EffectType = (typeof EFFECT_TYPES)[number];
type GrantType = (typeof GRANT_TYPES)[number];
type DistanceUnit = (typeof DISTANCE_UNITS)[number];

/** A typed value (default of a parameter, step of a table): the fields its type uses. */
export type TypedValue = { text: string; faces: string; unit: DistanceUnit; flag: "" | "true" | "false"; assetId: string | null };

export type ParameterRow = { key: string; valueType: ParameterType; required: boolean; value: TypedValue };
export type OptionRow = { code: string; label: string; linkedAssetId: string | null; value: unknown };
export type ChoiceRow = { key: string; choiceType: (typeof FEATURE_CHOICE_TYPES)[number]; minimum: string; maximum: string; filterTypes: string[]; options: OptionRow[] };
export type ResourceRow = { key: string; name: string; maximum: string; recovery: (typeof RECOVERIES)[number] };
export type StepRow = { level: string; value: TypedValue };
export type TrackRow = { key: string; valueType: TrackType; scaleBy: (typeof SCALE_BY)[number]; steps: StepRow[] };
export type CostRow = { costType: (typeof COST_TYPES)[number]; resourceKey: string; amount: string };
export type ActivationRow = {
  key: string;
  activationType: (typeof ACTIVATION_TYPES)[number];
  trigger: string;
  /** Empty: no duration. */
  durationUnit: "" | (typeof DURATION_UNITS)[number];
  durationAmount: string;
  concentration: boolean;
  costs: CostRow[];
};
export type EffectRow = {
  key: string;
  /** Empty: always, while it applies. */
  activationKey: string;
  type: EffectType;
  /** MODIFIER, BASE_VALUE: the value changed; ADVANTAGE: what is rolled. */
  stat: string;
  /** Formula: MODIFIER amount, BASE_VALUE value, RESOURCE amount, MOVEMENT distance, HEAL/DAMAGE flat part. */
  amount: string;
  /** MODIFIER of an ability score: the score it stops at; empty: no limit. */
  maximumScore: string;
  mode: "ADVANTAGE" | "DISADVANTAGE";
  grantType: GrantType;
  grantValue: string;
  senseRange: string;
  /** HEAL/DAMAGE: no dice, fixed dice (count as a formula) or dice of a parameter or table. */
  dice: "NONE" | "FIXED" | "REF";
  diceCount: string;
  diceFaces: string;
  diceRef: string;
  damageType: string;
  movementMode: string;
  resourceKey: string;
  message: string;
  kept: Effect | null;
};
export type SupersedeRow = { key: string; targetAssetId: string | null; mode: (typeof SUPERSEDE_MODES)[number] };

export type FeatureParts = {
  parameters: ParameterRow[];
  choices: ChoiceRow[];
  resources: ResourceRow[];
  tracks: TrackRow[];
  activations: ActivationRow[];
  effects: EffectRow[];
  supersedes: SupersedeRow[];
};

export type Issue = { key: string; params?: Record<string, string | number> };

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));
const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);
const constant = (value: number): Expression => ({ type: "CONST", value });

export const blankValue = (): TypedValue => ({ text: "", faces: "6", unit: "ft", flag: "", assetId: null });

/** A stored typed value as the fields of its type. */
function typedValueOf(valueType: ParameterType, value: unknown): TypedValue {
  const blank = blankValue();
  if (value === null || value === undefined) return blank;
  switch (valueType) {
    case "BOOLEAN":
      return { ...blank, flag: value === true ? "true" : "false" };
    case "DIE": {
      const die = value as { count?: unknown; faces?: unknown };
      return { ...blank, text: text(die.count), faces: text(die.faces) };
    }
    case "DISTANCE": {
      const distance = value as { amount?: unknown; unit?: unknown };
      return { ...blank, text: text(distance.amount), unit: distance.unit === "m" ? "m" : "ft" };
    }
    case "ASSET_REF":
      return { ...blank, assetId: typeof value === "string" ? value : null };
    default:
      return { ...blank, text: text(value) };
  }
}

/** The value the fields stand for; null when they are empty. */
function valueOfTyped(valueType: ParameterType, value: TypedValue): unknown {
  switch (valueType) {
    case "BOOLEAN":
      return value.flag === "" ? null : value.flag === "true";
    case "DIE":
      return value.text.trim() === "" ? null : { count: numberOf(value.text), faces: Number(value.faces) };
    case "DISTANCE":
      return value.text.trim() === "" ? null : { amount: numberOf(value.text), unit: value.unit };
    case "ASSET_REF":
      return value.assetId;
    case "TEXT":
      return value.text.trim() || null;
    default:
      return numberOf(value.text);
  }
}

/** What is wrong with a typed value, as the API checks it; null when fine (or empty). */
function checkTypedValue(valueType: ParameterType, value: TypedValue): Issue | null {
  if (valueType === "BOOLEAN" || valueType === "ASSET_REF") return null;
  const typed = value.text.trim();
  if (typed === "") return null;
  if (valueType === "TEXT") return typed.length > 500 ? { key: "tooLong", params: { max: 500 } } : null;
  const number = numberOf(typed);
  if (number === null || !Number.isFinite(number)) return { key: "number" };
  if (valueType === "DIE") return Number.isInteger(number) && number >= 1 && number <= 100 ? null : { key: "between", params: { min: 1, max: 100 } };
  if (valueType === "DISTANCE") return number >= 0 && number <= 100_000 ? null : { key: "between", params: { min: 0, max: 100_000 } };
  if (valueType === "INTEGER" && !Number.isInteger(number)) return { key: "whole" };
  return Math.abs(number) <= 1_000_000 ? null : { key: "between", params: { min: -1_000_000, max: 1_000_000 } };
}

export const DIE_FACE_VALUES = DIE_FACES.map(String);

/* ---------- blanks ---------- */

export function blankParameter(rows: readonly ParameterRow[]): ParameterRow {
  return { key: freeKey("value", rows), valueType: "INTEGER", required: false, value: blankValue() };
}

export function blankChoice(rows: readonly ChoiceRow[]): ChoiceRow {
  return { key: freeKey("choice", rows), choiceType: "OPTION", minimum: "1", maximum: "1", filterTypes: [], options: [] };
}

export function blankOption(options: readonly OptionRow[]): OptionRow {
  return { code: freeKey("option", options.map((option) => ({ key: option.code }))), label: "", linkedAssetId: null, value: null };
}

export function blankResource(rows: readonly ResourceRow[]): ResourceRow {
  return { key: freeKey("uses", rows), name: "", maximum: "1", recovery: "LONG_REST" };
}

export function blankStep(level = ""): StepRow {
  return { level, value: blankValue() };
}

export function blankTrack(rows: readonly TrackRow[]): TrackRow {
  return { key: freeKey("table", rows), valueType: "INTEGER", scaleBy: "CLASS_LEVEL", steps: [blankStep("1")] };
}

export function blankActivation(rows: readonly ActivationRow[]): ActivationRow {
  return { key: freeKey("activation", rows), activationType: "ACTION", trigger: "", durationUnit: "", durationAmount: "", concentration: false, costs: [] };
}

export function blankCost(resources: readonly ResourceRow[]): CostRow {
  const resource = resources[0];
  return resource ? { costType: "RESOURCE", resourceKey: resource.key, amount: "1" } : { costType: "OTHER", resourceKey: "", amount: "1" };
}

/** A new effect of the kind, with the fields of the others empty. */
export function blankEffect(key: string, type: EffectType = "MODIFIER", activationKey = ""): EffectRow {
  return {
    key,
    activationKey,
    type,
    stat: type === "BASE_VALUE" ? "ability.str" : type === "ADVANTAGE" ? "save.all" : "ac",
    amount: type === "MODIFIER" || type === "RESOURCE" ? "1" : "",
    maximumScore: "",
    mode: "ADVANTAGE",
    grantType: "RESISTANCE",
    grantValue: "",
    senseRange: "60",
    dice: type === "HEAL" || type === "DAMAGE" ? "FIXED" : "NONE",
    diceCount: type === "HEAL" || type === "DAMAGE" ? "1" : "",
    diceFaces: "6",
    diceRef: "",
    damageType: "",
    movementMode: "FLY",
    resourceKey: "",
    message: "",
    kept: null,
  };
}

export function blankSupersede(rows: readonly SupersedeRow[]): SupersedeRow {
  return { key: freeKey("target", rows), targetAssetId: null, mode: "UPGRADE" };
}

export function blankParts(): FeatureParts {
  return { parameters: [], choices: [], resources: [], tracks: [], activations: [], effects: [], supersedes: [] };
}

/* ---------- stored → form ---------- */

function effectRowOf(effect: Effect): EffectRow {
  const row: EffectRow = { ...blankEffect(effect.key, "INFORMATION", effect.activationKey ?? ""), dice: "NONE", diceCount: "" };
  const keep = (): EffectRow => ({ ...row, kept: effect });
  if (effect.condition !== null) return keep();
  const payload = effect.payload as Payload;
  switch (payload.type) {
    case "MODIFIER":
      return { ...row, type: "MODIFIER", stat: payload.stat, amount: printFormula(payload.amount), maximumScore: payload.maximumScore === undefined ? "" : String(payload.maximumScore) };
    case "BASE_VALUE":
      return { ...row, type: "BASE_VALUE", stat: payload.stat, amount: printFormula(payload.value) };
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
    case "RESOURCE":
      return { ...row, type: "RESOURCE", resourceKey: payload.resourceKey, amount: printFormula(payload.amount) };
    case "HEAL":
    case "DAMAGE": {
      const dice = payload.dice as { count?: unknown; faces?: number; ref?: string } | undefined;
      return {
        ...row,
        type: payload.type,
        dice: !dice ? "NONE" : dice.ref !== undefined ? "REF" : "FIXED",
        diceCount: dice && dice.ref === undefined ? printFormula(dice.count) : "",
        diceFaces: dice?.faces !== undefined ? String(dice.faces) : "6",
        diceRef: dice?.ref ?? "",
        amount: payload.amount === undefined ? "" : printFormula(payload.amount),
        damageType: payload.type === "DAMAGE" ? payload.damageType : "",
      };
    }
    case "MOVEMENT":
      return { ...row, type: "MOVEMENT", movementMode: payload.mode, amount: printFormula(payload.distance) };
    case "INFORMATION":
      return { ...row, type: "INFORMATION", message: payload.message };
    default:
      return keep();
  }
}

export function partsOf(graph: Graph): FeatureParts {
  return {
    parameters: graph.parameters.map((parameter) => ({
      key: parameter.key,
      valueType: parameter.valueType,
      required: parameter.required,
      value: typedValueOf(parameter.valueType, parameter.defaultValue),
    })),
    choices: byOrder(graph.choices).map((choice) => ({
      key: choice.key,
      choiceType: choice.choiceType,
      minimum: String(choice.minimumSelections),
      maximum: String(choice.maximumSelections),
      filterTypes: [...(choice.optionFilter?.assetTypes ?? [])],
      options: choice.options.map((option) => ({ code: option.code, label: option.label, linkedAssetId: option.linkedAssetId, value: option.value })),
    })),
    resources: graph.resources.map((resource) => ({
      key: resource.key,
      name: resource.name,
      maximum: printFormula(resource.maximumExpression),
      recovery: resource.recovery,
    })),
    tracks: graph.scalingTracks.map((track) => ({
      key: track.key,
      valueType: track.valueType,
      scaleBy: track.scaleBy,
      steps: track.values.map((step) => ({ level: String(step.minimumLevel), value: typedValueOf(track.valueType, step.value) })),
    })),
    activations: graph.activations.map((activation) => ({
      key: activation.key,
      activationType: activation.activationType,
      trigger: activation.trigger ?? "",
      durationUnit: activation.duration?.unit ?? "",
      durationAmount: activation.duration?.amount ? printFormula(activation.duration.amount) : "",
      concentration: activation.concentration,
      costs: activation.costs.map((cost) => ({ costType: cost.costType, resourceKey: cost.resourceKey ?? "", amount: printFormula(cost.amountExpression) })),
    })),
    effects: byOrder(graph.effects).map(effectRowOf),
    supersedes: graph.supersedes.map((entry, index) => ({ key: `target_${index + 1}`, targetAssetId: entry.targetAssetId, mode: entry.mode })),
  };
}

/* ---------- form → stored ---------- */

/** A formula as an expression; an unreadable one stays a zero (the check refuses it before sending). */
const expression = (formula: string): Expression => (parseFormula(formula) as Expression | null) ?? constant(0);

function payloadOf(row: EffectRow): Payload {
  switch (row.type) {
    case "MODIFIER":
      return {
        type: "MODIFIER",
        stat: row.stat,
        amount: expression(row.amount),
        ...(isAbilityScore(row.stat) && numberOf(row.maximumScore) !== null ? { maximumScore: numberOf(row.maximumScore)! } : {}),
      };
    case "BASE_VALUE":
      return { type: "BASE_VALUE", stat: row.stat, value: expression(row.amount) };
    case "ADVANTAGE":
      return { type: "ADVANTAGE", mode: row.mode, on: row.stat };
    case "GRANT":
      return {
        type: "GRANT",
        grantType: row.grantType,
        value: row.grantType === "SENSE" ? `${row.grantValue}:${numberOf(row.senseRange) ?? 0}` : row.grantValue.trim(),
      };
    case "RESOURCE":
      return { type: "RESOURCE", resourceKey: row.resourceKey, amount: expression(row.amount) };
    case "HEAL":
    case "DAMAGE": {
      const dice =
        row.dice === "FIXED"
          ? { dice: { count: expression(row.diceCount), faces: Number(row.diceFaces) } }
          : row.dice === "REF"
            ? { dice: { ref: row.diceRef } }
            : {};
      const roll = { ...dice, ...(row.amount.trim() ? { amount: expression(row.amount) } : {}) };
      return (row.type === "DAMAGE" ? { type: "DAMAGE", damageType: row.damageType, ...roll } : { type: "HEAL", ...roll }) as Payload;
    }
    case "MOVEMENT":
      return { type: "MOVEMENT", mode: row.movementMode, distance: expression(row.amount) };
    case "INFORMATION":
      return { type: "INFORMATION", message: row.message.trim() };
  }
}

/** What the parts stand for, as the API's graph parts; entries ordered as listed. */
export function graphOf(parts: FeatureParts): Graph {
  return {
    parameters: parts.parameters.map((row) => ({
      key: row.key,
      valueType: row.valueType,
      required: row.required,
      defaultValue: valueOfTyped(row.valueType, row.value) as never,
    })),
    choices: parts.choices.map((row, displayOrder) => ({
      key: row.key,
      choiceType: row.choiceType,
      minimumSelections: numberOf(row.minimum) ?? 0,
      maximumSelections: numberOf(row.maximum) ?? 1,
      optionFilter: row.choiceType === "ASSET" && row.filterTypes.length ? { assetTypes: [...row.filterTypes] as never } : null,
      displayOrder,
      options: row.options.map((option) => ({
        code: option.code,
        label: option.label.trim(),
        value: option.value as never,
        linkedAssetId: row.choiceType === "ASSET" || row.choiceType === "OPTION" ? option.linkedAssetId : null,
      })),
    })),
    resources: parts.resources.map((row) => ({ key: row.key, name: row.name.trim(), maximumExpression: expression(row.maximum), recovery: row.recovery })),
    scalingTracks: parts.tracks.map((row) => ({
      key: row.key,
      valueType: row.valueType,
      scaleBy: row.scaleBy,
      values: row.steps.map((step) => ({ minimumLevel: numberOf(step.level) ?? 0, value: valueOfTyped(row.valueType, step.value) as never })),
    })),
    activations: parts.activations.map((row) => ({
      key: row.key,
      activationType: row.activationType,
      trigger: row.activationType === "REACTION" ? row.trigger.trim() || null : null,
      duration: row.durationUnit
        ? { unit: row.durationUnit, amount: COUNTED_DURATIONS.has(row.durationUnit) && row.durationAmount.trim() ? expression(row.durationAmount) : null }
        : null,
      concentration: row.concentration,
      costs: row.costs.map((cost) => ({
        costType: cost.costType,
        resourceKey: cost.costType === "RESOURCE" ? cost.resourceKey : null,
        amountExpression: expression(cost.amount),
      })),
    })),
    effects: parts.effects.map((row, displayOrder) =>
      row.kept
        ? { ...row.kept, activationKey: row.activationKey || null, displayOrder }
        : { key: row.key, activationKey: row.activationKey || null, condition: null, payload: payloadOf(row), displayOrder },
    ),
    supersedes: parts.supersedes.map((row) => ({ targetAssetId: row.targetAssetId ?? "", mode: row.mode })),
  };
}

/* ---------- variables ---------- */

const NUMERIC_PARAMETERS: ReadonlySet<ParameterType> = new Set(["INTEGER", "DECIMAL", "BOOLEAN", "DISTANCE"]);
const NUMERIC_TRACKS: ReadonlySet<TrackType> = new Set(["INTEGER", "DECIMAL", "DISTANCE"]);

/**
 * What formulas of these parts may use, as the API allows it (`buildVocabulary`); `names` holds the
 * options' labels for the variables of choices (`choice.<key>.<option>`: 1 when chosen, else 0).
 */
export function vocabularyOf(parts: Pick<FeatureParts, "parameters" | "choices" | "tracks" | "resources">) {
  const base = new Set(CONTEXT_VARIABLES);
  const dice = new Set<string>();
  for (const parameter of parts.parameters) {
    if (NUMERIC_PARAMETERS.has(parameter.valueType)) base.add(`param.${parameter.key}`);
    else if (parameter.valueType === "DIE") dice.add(`param.${parameter.key}`);
  }
  for (const track of parts.tracks) {
    if (NUMERIC_TRACKS.has(track.valueType)) base.add(`scale.${track.key}`);
    else if (track.valueType === "DIE") dice.add(`scale.${track.key}`);
  }
  const names = new Map<string, string>();
  for (const choice of parts.choices) {
    for (const option of choice.options) {
      base.add(`choice.${choice.key}.${option.code}`);
      names.set(`choice.${choice.key}.${option.code}`, option.label.trim() || option.code);
    }
  }
  const values = new Set(base);
  for (const resource of parts.resources) values.add(`resource.${resource.key}.max`);
  return { base, values, dice, names };
}

/* ---------- checks ---------- */

type Add = (path: string, issue: Issue | null) => void;

const formulaIssue = (formula: string, allowed: ReadonlySet<string>): Issue | null => checkFormula(formula, allowed) as FormulaIssue | null;

function wholeIn(value: string, min: number, max: number): Issue | null {
  const number = numberOf(value);
  if (number === null) return { key: "required" };
  if (!Number.isInteger(number)) return { key: "whole" };
  return number < min || number > max ? { key: "between", params: { min, max } } : null;
}

function checkKeys(part: string, rows: readonly { key: string }[], add: Add, typed: boolean): void {
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    if (typed && !KEY_PATTERN.test(row.key)) add(`${part}.${index}.key`, { key: "keyFormat" });
    else if (seen.has(row.key)) add(`${part}.${index}.key`, { key: "keyTaken" });
    seen.add(row.key);
  });
  if (rows.length > PART_MAX) add(part, { key: "tooMany", params: { max: PART_MAX } });
}

function checkEffect(row: EffectRow, at: string, vocabulary: ReturnType<typeof vocabularyOf>, resources: ReadonlySet<string>, add: Add): void {
  if (row.kept) return;
  const required = (path: string, value: string) => add(`${at}.${path}`, value.trim() ? null : { key: "required" });
  switch (row.type) {
    case "MODIFIER":
    case "BASE_VALUE":
    case "MOVEMENT":
      add(`${at}.amount`, formulaIssue(row.amount, vocabulary.values));
      if (row.type !== "MOVEMENT") required("stat", row.stat);
      if (row.type === "MODIFIER" && isAbilityScore(row.stat) && row.maximumScore.trim()) add(`${at}.maximumScore`, wholeIn(row.maximumScore, 1, 30));
      return;
    case "ADVANTAGE":
      required("stat", row.stat);
      return;
    case "GRANT":
      required("grantValue", row.grantValue);
      if (row.grantValue.length > 200) add(`${at}.grantValue`, { key: "tooLong", params: { max: 200 } });
      if (row.grantType === "SENSE") add(`${at}.senseRange`, wholeIn(row.senseRange, 0, 10_000));
      return;
    case "RESOURCE":
      add(`${at}.resourceKey`, resources.has(row.resourceKey) ? null : { key: "required" });
      add(`${at}.amount`, formulaIssue(row.amount, vocabulary.values));
      return;
    case "HEAL":
    case "DAMAGE":
      if (row.type === "DAMAGE") required("damageType", row.damageType);
      if (row.dice === "FIXED") add(`${at}.diceCount`, formulaIssue(row.diceCount, vocabulary.values));
      if (row.dice === "REF") add(`${at}.diceRef`, vocabulary.dice.has(row.diceRef) ? null : { key: "required" });
      if (row.amount.trim()) add(`${at}.amount`, formulaIssue(row.amount, vocabulary.values));
      else if (row.dice === "NONE") add(`${at}.amount`, { key: "rollNeedsPart" });
      return;
    case "INFORMATION":
      required("message", row.message);
      if (row.message.length > 2_000) add(`${at}.message`, { key: "tooLong", params: { max: 2_000 } });
  }
}

/** The API's rules for the parts (schemas and `validateFeatureDefinition`), as issues by path. */
export function checkParts(parts: FeatureParts, add: Add): void {
  const vocabulary = vocabularyOf(parts);

  checkKeys("parameters", parts.parameters, add, true);
  parts.parameters.forEach((row, index) => add(`parameters.${index}.value`, checkTypedValue(row.valueType, row.value)));

  checkKeys("choices", parts.choices, add, false);
  parts.choices.forEach((row, index) => {
    const at = `choices.${index}`;
    const minimum = wholeIn(row.minimum, 0, 50);
    const maximum = wholeIn(row.maximum, 1, 50);
    add(`${at}.minimum`, minimum);
    add(`${at}.maximum`, maximum);
    const min = numberOf(row.minimum) ?? 0;
    if (!minimum && !maximum && min > (numberOf(row.maximum) ?? 0)) add(`${at}.minimum`, { key: "minAboveMax" });
    const filtered = row.choiceType === "ASSET" && row.filterTypes.length > 0;
    if (!row.options.length && !filtered) add(`${at}.options`, { key: "choiceEmpty" });
    else if (!filtered && row.options.length < min) add(`${at}.options`, { key: "fewOptions", params: { count: min } });
    if (row.options.length > 100) add(`${at}.options`, { key: "tooMany", params: { max: 100 } });
    row.options.forEach((option, optionIndex) => {
      const label = option.label.trim();
      add(`${at}.options.${optionIndex}.label`, !label ? { key: "required" } : label.length > 160 ? { key: "tooLong", params: { max: 160 } } : null);
    });
  });

  checkKeys("resources", parts.resources, add, true);
  parts.resources.forEach((row, index) => {
    const name = row.name.trim();
    add(`resources.${index}.name`, !name ? { key: "required" } : name.length > 160 ? { key: "tooLong", params: { max: 160 } } : null);
    add(`resources.${index}.maximum`, formulaIssue(row.maximum, vocabulary.base));
  });

  checkKeys("tracks", parts.tracks, add, true);
  parts.tracks.forEach((row, index) => {
    const at = `tracks.${index}`;
    if (!row.steps.length) add(`${at}.steps`, { key: "trackEmpty" });
    let previous = 0;
    row.steps.forEach((step, stepIndex) => {
      const level = wholeIn(step.level, 1, 30);
      const current = numberOf(step.level) ?? 0;
      add(`${at}.steps.${stepIndex}.level`, level ?? (current <= previous ? { key: "ascending" } : null));
      if (!level) previous = current;
      const typed = valueOfTyped(row.valueType, step.value);
      add(`${at}.steps.${stepIndex}.value`, typed === null ? { key: "required" } : checkTypedValue(row.valueType, step.value));
    });
  });

  const resources = new Set(parts.resources.map((row) => row.key));
  checkKeys("activations", parts.activations, add, false);
  parts.activations.forEach((row, index) => {
    const at = `activations.${index}`;
    if (row.trigger.length > 500) add(`${at}.trigger`, { key: "tooLong", params: { max: 500 } });
    if (row.durationUnit && COUNTED_DURATIONS.has(row.durationUnit) && row.durationAmount.trim()) {
      add(`${at}.durationAmount`, formulaIssue(row.durationAmount, vocabulary.values));
    }
    if (row.costs.length > 10) add(`${at}.costs`, { key: "tooMany", params: { max: 10 } });
    row.costs.forEach((cost, costIndex) => {
      if (cost.costType === "RESOURCE" && !resources.has(cost.resourceKey)) add(`${at}.costs.${costIndex}.resourceKey`, { key: "required" });
      add(`${at}.costs.${costIndex}.amount`, formulaIssue(cost.amount, vocabulary.values));
    });
  });

  checkKeys("effects", parts.effects, add, false);
  const activations = new Set(parts.activations.map((row) => row.key));
  parts.effects.forEach((row, index) => {
    if (row.activationKey && !activations.has(row.activationKey)) add(`effects.${index}.activationKey`, { key: "required" });
    checkEffect(row, `effects.${index}`, vocabulary, resources, add);
  });

  const targets = new Set<string>();
  parts.supersedes.forEach((row, index) => {
    if (!row.targetAssetId) add(`supersedes.${index}.targetAssetId`, { key: "required" });
    else if (targets.has(row.targetAssetId)) add(`supersedes.${index}.targetAssetId`, { key: "duplicate" });
    if (row.targetAssetId) targets.add(row.targetAssetId);
  });
  if (parts.supersedes.length > SUPERSEDES_MAX) add("supersedes", { key: "tooMany", params: { max: SUPERSEDES_MAX } });
}

/**
 * Renaming a row's key as it is typed, carrying the references along. References follow only to a
 * key no other row has: while the typed key collides with another row's (`uses2` → `uses` on the
 * way to `uses3`), they stay on the key they named, so the other row's references are never taken
 * over; they follow once the key is free again.
 */
export function keyRenamer<Row extends { key: string }>(rows: () => readonly Row[], carry: (from: string, to: string) => void) {
  const referenced = new WeakMap<Row, string>();

  return (row: Row, key: string): void => {
    const from = referenced.get(row) ?? row.key;
    row.key = key;
    if (!key || rows().some((other) => other !== row && other.key === key)) {
      referenced.set(row, from);
      return;
    }
    carry(from, key);
    referenced.set(row, key);
  };
}

/** Keys of other parts a key change carries along: formulas and references naming the old key. */
export function renameVariable(parts: FeatureParts, from: string, to: string): void {
  if (from === to) return;
  // Keys are free text while typed (`a(`): every special character of the old one is escaped.
  const pattern = new RegExp(`(?<![\\w.])${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "g");
  const swap = (formula: string) => formula.replace(pattern, () => to);
  for (const resource of parts.resources) resource.maximum = swap(resource.maximum);
  for (const activation of parts.activations) {
    activation.durationAmount = swap(activation.durationAmount);
    for (const cost of activation.costs) cost.amount = swap(cost.amount);
  }
  for (const effect of parts.effects) {
    effect.amount = swap(effect.amount);
    effect.diceCount = swap(effect.diceCount);
    if (effect.diceRef === from) effect.diceRef = to;
    // An effect kept as stored names variables inside its expressions (`{ type: "VAR", key }`,
    // dice references): every value naming exactly the old key follows.
    if (effect.kept) effect.kept = renamedIn(effect.kept, from, to);
  }
}

function renamedIn<T>(value: T, from: string, to: string): T {
  if (value === from) return to as T;
  if (Array.isArray(value)) return value.map((entry: unknown) => renamedIn(entry, from, to)) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, renamedIn(entry, from, to)])) as T;
  }
  return value;
}

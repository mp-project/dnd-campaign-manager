import { type Ability, DIE_FACES } from "@/core/rules/vocabulary";

import type { FullSpell } from "./api";

/**
 * Effects, choices and scaling of a spell as the editor's form holds them, numbers as typed text.
 * `partsOf` reads them from a spell, `partValuesOf` turns them back into what the API takes,
 * `checkParts` applies the API's rules.
 *
 * Effects are templates: damage and healing with dice that grow per slot level above the spell's or
 * come from a scaling track (cantrips), plus the spellcasting modifier; a bonus, a set value,
 * advantage, something granted (a condition, a resistance …), movement or a note. Effects the
 * templates can't show (a condition expression, another formula) stay as stored (`kept`) and can
 * only be removed. Choices with fixed options are edited; choices among content stay as stored.
 */

type Effect = FullSpell["effects"][number];
type Choice = FullSpell["choices"][number];
type Track = FullSpell["scalingTracks"][number];
type Payload = Effect["payload"];
type Expression = Extract<Payload, { type: "MODIFIER" }>["amount"];

export const RESOLUTIONS = ["AUTOMATIC", "MELEE_SPELL_ATTACK", "RANGED_SPELL_ATTACK", "SAVING_THROW"] as const satisfies readonly Effect["resolution"][];
export const SAVE_OUTCOMES = ["NO_EFFECT", "HALF", "PARTIAL"] as const satisfies readonly NonNullable<Effect["onSave"]>[];
export const SPELL_EFFECT_TYPES = ["DAMAGE", "HEAL", "GRANT", "MODIFIER", "BASE_VALUE", "ADVANTAGE", "MOVEMENT", "INFORMATION"] as const;
export type SpellEffectType = (typeof SPELL_EFFECT_TYPES)[number];
/** What a spell grants its targets; a condition first, as spells mostly impose one. */
export const SPELL_GRANT_TYPES = ["CONDITION", "RESISTANCE", "IMMUNITY", "VULNERABILITY", "CONDITION_IMMUNITY", "SENSE", "LANGUAGE", "PROFICIENCY"] as const;
type SpellGrantType = (typeof SPELL_GRANT_TYPES)[number];
/** Choices with fixed options; `ASSET` choices (among content) are kept as stored. */
export const CHOICE_TYPES = ["OPTION", "DAMAGE_TYPE", "OTHER"] as const;
export const SCALE_BY = ["CHARACTER_LEVEL", "SLOT_LEVEL"] as const satisfies readonly Track["scaleBy"][];
export const SCALING_VALUE_TYPES = ["DIE", "INTEGER", "DECIMAL", "DISTANCE", "TEXT"] as const satisfies readonly Track["valueType"][];
export const DISTANCE_UNITS = ["ft", "m"] as const;
/** Character levels for `CHARACTER_LEVEL` scaling; slot levels end at 9. */
const MAX_CHARACTER_LEVEL = 20;
const MAX_SLOT_LEVEL = 9;
const KEY_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
const MODIFIER_VARIABLE = "caster.modifier";
const SLOT_ABOVE_VARIABLE = "slot.above";
const TRACK_PREFIX = "scale.";

export type EffectRow = {
  key: string;
  /** "" for none. */
  targetKey: string;
  resolution: Effect["resolution"];
  saveAbility: Ability;
  onSave: NonNullable<Effect["onSave"]>;
  dependsOn: string[];
  type: SpellEffectType;
  /** DAMAGE/HEAL: dice typed here, or the dice of a scaling track. */
  diceSource: "FIXED" | "TRACK";
  diceCount: string;
  diceFaces: string;
  /** Extra dice per slot level above the spell's (spells with a level only). */
  perSlot: string;
  diceTrack: string;
  /** DAMAGE/HEAL flat part; MODIFIER amount, BASE_VALUE value, MOVEMENT distance. */
  amount: string;
  addModifier: boolean;
  damageType: string;
  /** MODIFIER, BASE_VALUE: the value changed; ADVANTAGE: what is rolled. */
  stat: string;
  mode: "ADVANTAGE" | "DISADVANTAGE";
  grantType: SpellGrantType;
  grantValue: string;
  senseRange: string;
  movementMode: string;
  message: string;
  kept: Effect | null;
};

export type OptionRow = { code: string; label: string; linkedAssetId: string | null };
export type ChoiceRow = {
  key: string;
  label: string;
  choiceType: (typeof CHOICE_TYPES)[number];
  minimumSelections: string;
  maximumSelections: string;
  options: OptionRow[];
  kept: Choice | null;
};

export type StepRow = { minimumLevel: string; number: string; count: string; faces: string; distance: string; unit: (typeof DISTANCE_UNITS)[number]; text: string };
export type TrackRow = { key: string; scaleBy: Track["scaleBy"]; valueType: Track["valueType"]; steps: StepRow[] };

export type SpellPartsForm = { effects: EffectRow[]; choices: ChoiceRow[]; scalingTracks: TrackRow[] };

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const constant = (value: number): Expression => ({ type: "CONST", value });
const variable = (key: string): Expression => ({ type: "VAR", key });
type Node = { type?: unknown; value?: unknown; key?: unknown; args?: unknown };
const nodeOf = (expression: unknown) => (expression ?? {}) as Node;
const constOf = (expression: unknown): number | null => {
  const node = nodeOf(expression);
  return node.type === "CONST" && typeof node.value === "number" ? node.value : null;
};
const isVar = (expression: unknown, key: string) => {
  const node = nodeOf(expression);
  return node.type === "VAR" && node.key === key;
};
const argsOf = (expression: unknown, type: string): unknown[] | null => {
  const node = nodeOf(expression);
  return node.type === type && Array.isArray(node.args) && node.args.length === 2 ? node.args : null;
};

/** A typed number, or null for an empty field (NaN for something that isn't one). */
export function numberOf(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  return trimmed === "" ? null : Number(trimmed);
}

/** A key not used by `rows` yet (`<prefix>_<n>`). */
export function freeKey(prefix: string, rows: readonly { key: string }[]): string {
  const used = new Set(rows.map((row) => row.key));
  let index = rows.length + 1;
  while (used.has(`${prefix}_${index}`)) index += 1;
  return `${prefix}_${index}`;
}

export function blankEffect(key: string, type: SpellEffectType = "DAMAGE"): EffectRow {
  return {
    key,
    targetKey: "",
    resolution: type === "DAMAGE" ? "SAVING_THROW" : "AUTOMATIC",
    saveAbility: "dex",
    onSave: "HALF",
    dependsOn: [],
    type,
    diceSource: "FIXED",
    diceCount: type === "DAMAGE" || type === "HEAL" ? "1" : "",
    diceFaces: type === "DAMAGE" || type === "HEAL" ? "6" : "",
    perSlot: "",
    diceTrack: "",
    amount: type === "MODIFIER" ? "1" : "",
    addModifier: false,
    damageType: type === "DAMAGE" ? "FIRE" : "",
    stat: type === "BASE_VALUE" ? "ac" : type === "ADVANTAGE" ? "attack" : "ac",
    mode: "ADVANTAGE",
    grantType: "CONDITION",
    grantValue: "",
    senseRange: "60",
    movementMode: "WALK",
    message: "",
    kept: null,
  };
}

export const blankOption = (rows: readonly OptionRow[]): OptionRow => ({
  code: freeKey("option", rows.map((row) => ({ key: row.code }))),
  label: "",
  linkedAssetId: null,
});
export const blankChoice = (rows: readonly ChoiceRow[]): ChoiceRow => ({
  key: freeKey("choice", rows),
  label: "",
  choiceType: "OPTION",
  minimumSelections: "1",
  maximumSelections: "1",
  options: [],
  kept: null,
});
export const blankStep = (minimumLevel = ""): StepRow => ({ minimumLevel, number: "", count: "1", faces: "10", distance: "", unit: "ft", text: "" });
export const blankTrack = (rows: readonly TrackRow[], spellLevel: number): TrackRow => ({
  key: freeKey(spellLevel === 0 ? "dice" : "slot", rows),
  scaleBy: spellLevel === 0 ? "CHARACTER_LEVEL" : "SLOT_LEVEL",
  valueType: "DIE",
  steps: [blankStep(String(Math.max(spellLevel, 1)))],
});

/** Dice and flat part of a damage or healing payload, when the templates can show them. */
function rollRowOf(payload: Extract<Payload, { type: "DAMAGE" | "HEAL" }>): Partial<EffectRow> | null {
  const roll: Partial<EffectRow> = {};
  const dice = payload.dice as { count?: unknown; faces?: number; ref?: string } | undefined;
  if (dice?.ref !== undefined) {
    if (!dice.ref.startsWith(TRACK_PREFIX)) return null;
    Object.assign(roll, { diceSource: "TRACK", diceTrack: dice.ref.slice(TRACK_PREFIX.length), diceCount: "", diceFaces: "" });
  } else if (dice) {
    let count = constOf(dice.count);
    let perSlot: number | null = null;
    const sum = argsOf(dice.count, "ADD");
    if (count === null && sum) {
      count = constOf(sum[0]);
      const product = argsOf(sum[1], "MULTIPLY");
      if (product) perSlot = isVar(product[0], SLOT_ABOVE_VARIABLE) ? constOf(product[1]) : isVar(product[1], SLOT_ABOVE_VARIABLE) ? constOf(product[0]) : null;
      if (perSlot === null) return null;
    }
    if (count === null) return null;
    Object.assign(roll, { diceSource: "FIXED", diceCount: String(count), diceFaces: String(dice.faces), perSlot: text(perSlot) });
  } else {
    Object.assign(roll, { diceCount: "", diceFaces: "" });
  }
  if (payload.amount !== undefined) {
    const sum = argsOf(payload.amount, "ADD");
    if (isVar(payload.amount, MODIFIER_VARIABLE)) Object.assign(roll, { addModifier: true, amount: "" });
    else if (constOf(payload.amount) !== null) roll.amount = String(constOf(payload.amount));
    else if (sum && constOf(sum[0]) !== null && isVar(sum[1], MODIFIER_VARIABLE)) Object.assign(roll, { amount: String(constOf(sum[0])), addModifier: true });
    else if (sum && constOf(sum[1]) !== null && isVar(sum[0], MODIFIER_VARIABLE)) Object.assign(roll, { amount: String(constOf(sum[1])), addModifier: true });
    else return null;
  }
  return roll;
}

/** A stored effect as a template row, or kept as it is when the templates can't show it. */
function effectRowOf(effect: Effect): EffectRow {
  const row: EffectRow = {
    ...blankEffect(effect.key, "INFORMATION"),
    targetKey: effect.targetKey ?? "",
    resolution: effect.resolution,
    saveAbility: (effect.saveAbility as Ability | null) ?? "dex",
    onSave: effect.onSave ?? "HALF",
    dependsOn: [...effect.dependsOnEffectKeys],
  };
  const keep = (): EffectRow => ({ ...row, kept: effect });
  if (effect.condition !== null) return keep();
  const payload = effect.payload;
  switch (payload.type) {
    case "DAMAGE":
    case "HEAL": {
      const roll = rollRowOf(payload);
      if (!roll) return keep();
      return { ...row, ...roll, type: payload.type, damageType: payload.type === "DAMAGE" ? payload.damageType : "" };
    }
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
      if (!(SPELL_GRANT_TYPES as readonly string[]).includes(payload.grantType)) return keep();
      return { ...row, type: "GRANT", grantType: payload.grantType as SpellGrantType, grantValue: payload.value };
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

function choiceRowOf(choice: Choice): ChoiceRow {
  const base: ChoiceRow = {
    key: choice.key,
    label: choice.label,
    choiceType: "OPTION",
    minimumSelections: String(choice.minimumSelections),
    maximumSelections: String(choice.maximumSelections),
    options: choice.options.map((option) => ({ ...option })),
    kept: null,
  };
  if (choice.choiceType === "ASSET" || choice.optionFilter !== null) return { ...base, kept: choice };
  return { ...base, choiceType: choice.choiceType };
}

function stepOf(track: Track, step: Track["values"][number]): StepRow {
  const row = blankStep(String(step.minimumLevel));
  const value = step.value as unknown;
  switch (track.valueType) {
    case "DIE": {
      const die = value as { count: number; faces: number };
      return { ...row, count: String(die.count), faces: String(die.faces) };
    }
    case "DISTANCE": {
      const distance = value as { amount: number; unit: (typeof DISTANCE_UNITS)[number] };
      return { ...row, distance: String(distance.amount), unit: distance.unit };
    }
    case "TEXT":
      return { ...row, text: String(value) };
    default:
      return { ...row, number: String(value) };
  }
}

const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);

export function partsOf(spell: Pick<FullSpell, "effects" | "choices" | "scalingTracks">): SpellPartsForm {
  return {
    effects: byOrder(spell.effects).map(effectRowOf),
    choices: byOrder(spell.choices).map(choiceRowOf),
    scalingTracks: spell.scalingTracks.map((track) => ({
      key: track.key,
      scaleBy: track.scaleBy,
      valueType: track.valueType,
      steps: track.values.map((step) => stepOf(track, step)),
    })),
  };
}

export const blankParts = (): SpellPartsForm => ({ effects: [], choices: [], scalingTracks: [] });

/** The dice count, growing per slot level above the spell's when asked to. */
function countOf(row: EffectRow, spellLevel: number): Expression {
  const count = constant(numberOf(row.diceCount) ?? 0);
  const perSlot = spellLevel > 0 ? numberOf(row.perSlot) : null;
  return perSlot === null ? count : { type: "ADD", args: [count, { type: "MULTIPLY", args: [variable(SLOT_ABOVE_VARIABLE), constant(perSlot)] }] };
}

function rollOf(row: EffectRow, spellLevel: number) {
  const flat = numberOf(row.amount);
  const fixedDice = row.diceSource === "FIXED" && numberOf(row.diceCount) !== null && row.diceFaces !== "";
  const dice = row.diceSource === "TRACK" ? { ref: `${TRACK_PREFIX}${row.diceTrack}` } : fixedDice ? { count: countOf(row, spellLevel), faces: Number(row.diceFaces) } : undefined;
  const amount: Expression | undefined =
    flat !== null && row.addModifier
      ? { type: "ADD", args: [constant(flat), variable(MODIFIER_VARIABLE)] }
      : row.addModifier
        ? variable(MODIFIER_VARIABLE)
        : flat !== null
          ? constant(flat)
          : undefined;
  return { ...(dice ? { dice } : {}), ...(amount ? { amount } : {}) };
}

function payloadOf(row: EffectRow, spellLevel: number): Payload {
  const amount = numberOf(row.amount);
  switch (row.type) {
    case "DAMAGE":
      return { type: "DAMAGE", damageType: row.damageType, ...rollOf(row, spellLevel) } as Payload;
    case "HEAL":
      return { type: "HEAL", ...rollOf(row, spellLevel) } as Payload;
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
    case "MOVEMENT":
      return { type: "MOVEMENT", mode: row.movementMode, distance: constant(amount ?? 0) };
    case "INFORMATION":
      return { type: "INFORMATION", message: row.message.trim() };
  }
}

function stepValueOf(track: TrackRow, step: StepRow): unknown {
  switch (track.valueType) {
    case "DIE":
      return { count: numberOf(step.count) ?? 0, faces: Number(step.faces) };
    case "DISTANCE":
      return { amount: numberOf(step.distance) ?? 0, unit: step.unit };
    case "TEXT":
      return step.text.trim();
    default:
      return numberOf(step.number) ?? 0;
  }
}

/** What the parts stand for, as the API takes them; entries are ordered as listed. */
export function partValuesOf(parts: SpellPartsForm, spellLevel: number) {
  const keys = new Set(parts.effects.map((row) => row.key));
  return {
    effects: parts.effects.map((row, index): Effect => {
      if (row.kept) return { ...row.kept, displayOrder: index };
      const save = row.resolution === "SAVING_THROW";
      return {
        key: row.key,
        targetKey: row.targetKey || null,
        resolution: row.resolution,
        saveAbility: save ? row.saveAbility : null,
        onSave: save ? row.onSave : null,
        dependsOnEffectKeys: row.dependsOn.filter((key) => key !== row.key && keys.has(key)),
        condition: null,
        payload: payloadOf(row, spellLevel),
        displayOrder: index,
      };
    }),
    choices: parts.choices.map((row, index): Choice =>
      row.kept
        ? { ...row.kept, displayOrder: index }
        : {
            key: row.key,
            label: row.label.trim(),
            choiceType: row.choiceType,
            minimumSelections: numberOf(row.minimumSelections) ?? 0,
            maximumSelections: numberOf(row.maximumSelections) ?? 0,
            optionFilter: null,
            displayOrder: index,
            options: row.options.map((option) => ({ code: option.code, label: option.label.trim(), linkedAssetId: option.linkedAssetId })),
          },
    ),
    scalingTracks: parts.scalingTracks.map(
      (track): Track => ({
        key: track.key,
        scaleBy: track.scaleBy,
        valueType: track.valueType,
        values: track.steps.map((step) => ({ minimumLevel: numberOf(step.minimumLevel) ?? 0, value: stepValueOf(track, step) as never })),
      }),
    ),
  };
}

/** Message keys of the checks (`spells.editor.errors.<key>`) with their parameters. */
type Issue = { key: string; params?: Record<string, number> };

/** Effects that depend on themselves through other effects. */
function cyclic(rows: readonly EffectRow[]): Set<string> {
  const edges = new Map(rows.map((row) => [row.key, row.kept?.dependsOnEffectKeys ?? row.dependsOn]));
  const found = new Set<string>();
  for (const start of edges.keys()) {
    const seen = new Set<string>();
    let frontier = [...(edges.get(start) ?? [])];
    while (frontier.length && !found.has(start)) {
      const next: string[] = [];
      for (const node of frontier) {
        if (node === start) found.add(start);
        else if (!seen.has(node)) {
          seen.add(node);
          next.push(...(edges.get(node) ?? []));
        }
      }
      frontier = next;
    }
  }
  return found;
}

/**
 * The API's rules for the parts, as issues by path (`effects.0.diceCount`, `scalingTracks.1.key`).
 * `targetKeys` are the targets of the form, `spellLevel` the level it names.
 */
export function checkParts(parts: SpellPartsForm, spellLevel: number, targetKeys: ReadonlySet<string>): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const required: Issue = { key: "required" };
  const whole = (value: number | null, min: number, max: number): Issue | null =>
    value === null ? required : !Number.isInteger(value) || value < min || value > max ? { key: "range", params: { min, max } } : null;
  const finite = (value: number | null, min: number, max: number): Issue | null =>
    value === null ? required : Number.isNaN(value) || value < min || value > max ? { key: "between", params: { min, max } } : null;
  const tooLong = (value: string, max: number): Issue | null => (value.length > max ? { key: "tooLong", params: { max } } : null);
  const dieTracks = new Set(parts.scalingTracks.filter((track) => track.valueType === "DIE").map((track) => track.key));

  const loops = cyclic(parts.effects);
  parts.effects.forEach((row, index) => {
    const path = `effects.${index}`;
    if (loops.has(row.key)) set(`${path}.dependsOn`, { key: "cycle" });
    const target = row.kept ? row.kept.targetKey : row.targetKey || null;
    if (target !== null && !targetKeys.has(target)) set(`${path}.targetKey`, { key: "targetMissing" });
    if (row.kept) return;
    if (row.type === "DAMAGE" || row.type === "HEAL") {
      if (row.type === "DAMAGE" && !row.damageType) set(`${path}.damageType`, required);
      if (row.diceSource === "TRACK") {
        set(`${path}.diceTrack`, dieTracks.has(row.diceTrack) ? null : { key: row.diceTrack ? "trackMissing" : "required" });
      } else if (row.diceCount.trim() || row.diceFaces) {
        set(`${path}.diceCount`, whole(numberOf(row.diceCount), 1, 100));
        set(`${path}.diceFaces`, row.diceFaces ? null : required);
        if (spellLevel > 0 && row.perSlot.trim()) set(`${path}.perSlot`, whole(numberOf(row.perSlot), 1, 100));
      } else if (!row.amount.trim() && !row.addModifier) {
        set(`${path}.diceCount`, { key: "rollNeeded" });
      }
      if (row.amount.trim()) set(`${path}.amount`, finite(numberOf(row.amount), -1_000_000, 1_000_000));
    }
    if (row.type === "MODIFIER" || row.type === "BASE_VALUE") set(`${path}.amount`, finite(numberOf(row.amount), -1_000_000, 1_000_000));
    if (row.type === "MOVEMENT") set(`${path}.amount`, finite(numberOf(row.amount), 0, 100_000));
    if (row.type === "GRANT") {
      set(`${path}.grantValue`, row.grantValue.trim() ? tooLong(row.grantValue.trim(), 180) : required);
      if (row.grantType === "SENSE") set(`${path}.senseRange`, finite(numberOf(row.senseRange), 0, 100_000));
    }
    if (row.type === "INFORMATION") set(`${path}.message`, row.message.trim() ? tooLong(row.message.trim(), 2000) : required);
  });

  parts.choices.forEach((row, index) => {
    const path = `choices.${index}`;
    if (row.kept) return;
    set(`${path}.label`, row.label.trim() ? tooLong(row.label.trim(), 160) : required);
    const min = numberOf(row.minimumSelections);
    const max = numberOf(row.maximumSelections);
    set(`${path}.minimumSelections`, whole(min, 0, 50));
    set(`${path}.maximumSelections`, whole(max, 1, 50));
    if (min !== null && max !== null && min > max) set(`${path}.minimumSelections`, { key: "minAboveMax" });
    if (row.options.length === 0) set(`${path}.options`, { key: "optionsNeeded" });
    else if (min !== null && row.options.length < min) set(`${path}.options`, { key: "optionsTooFew", params: { min } });
    const codes = new Set<string>();
    row.options.forEach((option, optionIndex) => {
      if (codes.has(option.code)) set(`${path}.options.${optionIndex}.label`, { key: "duplicate" });
      codes.add(option.code);
      set(`${path}.options.${optionIndex}.label`, option.label.trim() ? tooLong(option.label.trim(), 160) : required);
    });
  });

  parts.scalingTracks.forEach((track, index) => {
    const path = `scalingTracks.${index}`;
    set(`${path}.key`, KEY_PATTERN.test(track.key) ? null : { key: "trackKey" });
    if (track.scaleBy === "SLOT_LEVEL" && spellLevel === 0) set(`${path}.scaleBy`, { key: "cantripSlot" });
    if (track.steps.length === 0) set(`${path}.steps`, { key: "stepsNeeded" });
    const [low, high] = track.scaleBy === "SLOT_LEVEL" ? [Math.max(spellLevel, 1), MAX_SLOT_LEVEL] : [1, MAX_CHARACTER_LEVEL];
    let previous = 0;
    track.steps.forEach((step, stepIndex) => {
      const stepPath = `${path}.steps.${stepIndex}`;
      const level = numberOf(step.minimumLevel);
      set(`${stepPath}.minimumLevel`, whole(level, low, high));
      if (level !== null && level <= previous) set(`${stepPath}.minimumLevel`, { key: "ascending" });
      previous = level ?? previous;
      if (track.valueType === "DIE") {
        set(`${stepPath}.count`, whole(numberOf(step.count), 1, 100));
        set(`${stepPath}.faces`, (DIE_FACES as readonly number[]).includes(Number(step.faces)) ? null : required);
      } else if (track.valueType === "INTEGER") set(`${stepPath}.number`, whole(numberOf(step.number), -1_000_000, 1_000_000));
      else if (track.valueType === "DECIMAL") set(`${stepPath}.number`, finite(numberOf(step.number), -1_000_000, 1_000_000));
      else if (track.valueType === "DISTANCE") set(`${stepPath}.distance`, finite(numberOf(step.distance), 0, 100_000));
      else set(`${stepPath}.text`, step.text.trim() ? tooLong(step.text.trim(), 500) : required);
    });
  });

  for (const [part, rows] of [
    ["effects", parts.effects],
    ["choices", parts.choices],
    ["scalingTracks", parts.scalingTracks],
  ] as const) {
    if (rows.length > 50) set(part, { key: "rowsMax", params: { max: 50 } });
    const seen = new Set<string>();
    rows.forEach((row, index) => {
      if (seen.has(row.key)) set(`${part}.${index}.key`, { key: "duplicate" });
      seen.add(row.key);
    });
  }
  return issues;
}

/** Damage types as option codes of a `DAMAGE_TYPE` choice (codes are lower case). */
export const damageTypeCode = (type: string) => type.toLowerCase();

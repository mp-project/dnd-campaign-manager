import { ABILITIES, ARMOR_TRAININGS, CURRENCIES, DIE_FACES, SKILLS, WEAPON_TRAININGS } from "@/core/rules/vocabulary";
import { freeKey, numberOf } from "@/core/ui/formRows";
import { checkGrant, classBindingOf, grantOf, grantRowOf, type GrantRow } from "@/modules/features/grants";

import type { FullClass } from "./api";

/**
 * The rows of the class editor's form and how they become the API's parts: proficiencies, starting
 * equipment, the columns of the class table, features per level, choices, spellcasting and the
 * rules for taking the class as another class. Numbers are kept as typed text; what no longer
 * applies (a count of a fixed rule, money of an equipment-only option) is left out when sending.
 */

type Ability = (typeof ABILITIES)[number];
type Currency = (typeof CURRENCIES)[number];
type Definition = Pick<
  FullClass,
  "proficiencies" | "startingEquipment" | "progressionTracks" | "levels" | "choices" | "spellcasting" | "multiclass"
>;
type StoredChoice = FullClass["choices"][number];
type StoredGrant = FullClass["levels"][number]["featureGrants"][number];

export const PROFICIENCY_TYPES = ["ARMOR", "WEAPON", "TOOL", "SKILL", "SAVING_THROW"] as const;
export const ACQUISITION_MODES = ["STARTING_CLASS", "MULTICLASS"] as const;
export const SELECTION_MODES = ["FIXED", "CHOOSE"] as const;
export const EQUIPMENT_OPTION_TYPES = ["EQUIPMENT", "CURRENCY", "MIXED"] as const;
export const ENTRY_TYPES = ["FIXED_ITEM", "ITEM_CHOICE", "TOOL_CHOICE"] as const;
export const TRACK_VALUE_TYPES = ["INTEGER", "BONUS", "DIE", "DISTANCE", "TEXT"] as const;
/** The subclass choice is managed by the class itself (its level is the subclass selection level). */
export const CHOICE_TYPES = [
  "SKILL_PROFICIENCY",
  "EXPERTISE",
  "TOOL_PROFICIENCY",
  "EQUIPMENT",
  "WEAPON_MASTERY",
  "FIGHTING_STYLE",
  "FEAT",
  "SPELL",
  "INVOCATION",
  "METAMAGIC",
  "FEATURE_OPTION",
] as const;
export const REPLACEMENT_POLICIES = ["NONE", "ON_LEVEL_UP", "ON_LONG_REST", "ANY_TIME"] as const;
export const PREPARATION_MODES = ["PREPARED", "KNOWN", "SPELLBOOK"] as const;
export const RITUAL_MODES = ["NONE", "PREPARED", "SPELLBOOK"] as const;
export const ROUNDING_MODES = ["DOWN", "UP", "NONE"] as const;
export const SLOT_GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

type ChoiceType = (typeof CHOICE_TYPES)[number];
/** Content a choice of each type may offer as linked options or by its filter (the API's rule). */
export const CHOICE_ASSET_TYPES: Record<ChoiceType, readonly ("ITEM" | "FEATURE" | "FEAT" | "SPELL")[]> = {
  SKILL_PROFICIENCY: [],
  EXPERTISE: [],
  TOOL_PROFICIENCY: ["ITEM"],
  EQUIPMENT: ["ITEM"],
  WEAPON_MASTERY: ["ITEM"],
  FIGHTING_STYLE: ["FEATURE", "FEAT"],
  FEAT: ["FEAT"],
  SPELL: ["SPELL"],
  INVOCATION: ["FEATURE"],
  METAMAGIC: ["FEATURE"],
  FEATURE_OPTION: ["FEATURE"],
};

export type ProficiencyRow = {
  key: string;
  acquisitionMode: (typeof ACQUISITION_MODES)[number];
  type: (typeof PROFICIENCY_TYPES)[number];
  selectionMode: (typeof SELECTION_MODES)[number];
  choiceCount: string;
  options: { code: string | null; assetId: string | null }[];
};

/** An entry of an equipment option; `orPrevious` makes it an alternative to the entry before it. */
export type EntryRow = {
  key: string;
  entryType: (typeof ENTRY_TYPES)[number];
  itemAssetId: string | null;
  quantity: string;
  orPrevious: boolean;
  choiceCount: string;
  categories: string[];
  /** Items a stored choice is limited to; kept as they are. */
  codes: string[];
};
export type EquipmentRow = {
  key: string;
  name: string;
  optionType: (typeof EQUIPMENT_OPTION_TYPES)[number];
  currencyAmount: string;
  currencyCode: Currency | "";
  entries: EntryRow[];
};

/** A column of the class table; values by level as typed (a die as `1W6`/`1d6`, distances in feet). */
export type TrackRow = {
  key: string;
  label: string;
  valueType: (typeof TRACK_VALUE_TYPES)[number];
  unit: string;
  values: Record<number, string>;
};

/** A feature the class grants at a level, optionally only when a choice of the class picks it. */
export type ClassGrantRow = GrantRow & { level: string; choiceKey: string; isRequired: boolean };

export type ChoiceRow = {
  key: string;
  choiceType: ChoiceType;
  /** Empty: made at the start; with a grant, the level of the grant. */
  level: string;
  grantKey: string;
  minimum: string;
  maximum: string;
  /** A whole-number column of the level table that counts the selections instead; empty: minimum and maximum. */
  countTrackKey: string;
  replacementPolicy: (typeof REPLACEMENT_POLICIES)[number];
  filterTypes: string[];
  options: { code: string; label: string; linkedAssetId: string | null }[];
};

type SpellLevelRow = {
  cantrips: string;
  known: string;
  prepared: string;
  slots: string[];
  pactSlots: string;
  pactSlotLevel: string;
};

export type CastingForm = {
  castingType: "NONE" | "FULL" | "HALF" | "THIRD" | "PACT";
  ability: Ability | "";
  unlockLevel: string;
  preparationMode: (typeof PREPARATION_MODES)[number];
  spellListAssetId: string | null;
  ritualMode: (typeof RITUAL_MODES)[number] | "";
  numerator: string;
  denominator: string;
  rounding: (typeof ROUNDING_MODES)[number] | "";
  /** Which columns the spell table has; values of hidden columns are left out. */
  showCantrips: boolean;
  showKnown: boolean;
  showPrepared: boolean;
  /** Highest spell slot grade of the table (0: none). */
  slotGrades: number;
  levels: Record<number, SpellLevelRow>;
};

/** What the sections shared by the class and subclass editors read: the table, features, choices, spellcasting. */
export type SectionForm = {
  /** The class's highest level (a subclass's form carries its class's). */
  maximumLevel: string;
  tracks: TrackRow[];
  grants: ClassGrantRow[];
  choices: ChoiceRow[];
  casting: CastingForm;
};

export type DefinitionForm = {
  primaryMode: "ALL" | "ANY";
  primaryAbilities: Ability[];
  proficiencies: ProficiencyRow[];
  equipment: EquipmentRow[];
  tracks: TrackRow[];
  grants: ClassGrantRow[];
  choices: ChoiceRow[];
  /** The stored subclass choice's key and replacement rule, kept as they are. */
  subclassChoice: { key: string; replacementPolicy: (typeof REPLACEMENT_POLICIES)[number] };
  casting: CastingForm;
  multiclassMode: "ALL" | "ANY";
  requirements: { ability: Ability; minimum: string }[];
};

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);

/** Proficiency codes each type offers; tools are items. */
export function proficiencyCodes(type: ProficiencyRow["type"]): readonly string[] {
  switch (type) {
    case "ARMOR":
      return ARMOR_TRAININGS;
    case "WEAPON":
      return WEAPON_TRAININGS;
    case "SKILL":
      return SKILLS;
    case "SAVING_THROW":
      return ABILITIES;
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// Rows from the stored class
// ---------------------------------------------------------------------------

/** A value of a column as typed: dice as `1W6`, distances in feet (metres converted at 5 ft = 1,5 m). */
function trackText(valueType: TrackRow["valueType"], value: unknown): string {
  if (value === null || value === undefined) return "";
  if (valueType === "DIE" && typeof value === "object" && "faces" in value) {
    const die = value as { count: number; faces: number };
    return `${die.count}W${die.faces}`;
  }
  if (valueType === "DISTANCE" && typeof value === "object" && "amount" in value) {
    const length = value as { amount: number; unit: string };
    return String(length.unit === "m" ? Math.round((length.amount / 1.5) * 5) : length.amount);
  }
  return String(value);
}

function blankSpellLevel(): SpellLevelRow {
  return { cantrips: "", known: "", prepared: "", slots: SLOT_GRADES.map(() => ""), pactSlots: "", pactSlotLevel: "" };
}

function blankCasting(): CastingForm {
  return {
    castingType: "NONE",
    ability: "",
    unlockLevel: "1",
    preparationMode: "PREPARED",
    spellListAssetId: null,
    ritualMode: "",
    numerator: "",
    denominator: "",
    rounding: "",
    showCantrips: true,
    showKnown: false,
    showPrepared: true,
    slotGrades: 9,
    levels: {},
  };
}

/** Stored spellcasting of a class or subclass. */
type StoredCasting = Omit<NonNullable<Definition["spellcasting"]>, "castingType" | "spellcastingAbility" | "preparationMode"> & {
  castingType: CastingForm["castingType"];
  spellcastingAbility: Ability | null;
  preparationMode: CastingForm["preparationMode"] | "NONE";
};

export function castingOf(spellcasting: StoredCasting | null): CastingForm {
  if (!spellcasting || spellcasting.castingType === "NONE") return blankCasting();
  const levels: Record<number, SpellLevelRow> = {};
  for (const entry of spellcasting.levels) {
    levels[entry.level] = {
      cantrips: text(entry.cantripsKnown),
      known: text(entry.spellsKnown),
      prepared: text(entry.preparedSpells),
      slots: SLOT_GRADES.map((_, index) => text(entry.spellSlots[index])),
      pactSlots: text(entry.pactSlots),
      pactSlotLevel: text(entry.pactSlotLevel),
    };
  }
  const entries = spellcasting.levels;
  return {
    castingType: spellcasting.castingType,
    ability: spellcasting.spellcastingAbility ?? "",
    unlockLevel: text(spellcasting.unlockLevel),
    preparationMode: spellcasting.preparationMode === "NONE" ? "PREPARED" : spellcasting.preparationMode,
    spellListAssetId: spellcasting.spellListAssetId,
    ritualMode: spellcasting.ritualMode ?? "",
    numerator: text(spellcasting.multiclassNumerator),
    denominator: text(spellcasting.multiclassDenominator),
    rounding: spellcasting.multiclassRounding ?? "",
    showCantrips: entries.some((entry) => entry.cantripsKnown !== null) || !entries.length,
    showKnown: entries.some((entry) => entry.spellsKnown !== null),
    showPrepared: entries.some((entry) => entry.preparedSpells !== null) || !entries.length,
    slotGrades: entries.length ? Math.max(0, ...entries.map((entry) => entry.spellSlots.length)) : spellcasting.castingType === "PACT" ? 0 : 9,
    levels,
  };
}

/** Entries of one option: a stored group of alternatives becomes entries marked as "or the one before". */
function entriesOf(entries: FullClass["startingEquipment"][number]["entries"]): EntryRow[] {
  return entries.map((entry, index) => ({
    key: `entry_${index + 1}`,
    entryType: entry.entryType,
    itemAssetId: entry.itemAssetId,
    quantity: String(entry.quantity),
    orPrevious: index > 0 && entry.choiceGroup !== null && entries[index - 1]?.choiceGroup === entry.choiceGroup,
    choiceCount: text(entry.choiceCount),
    categories: [...(entry.typedFilter?.categories ?? [])],
    codes: [...(entry.typedFilter?.codes ?? [])],
  }));
}

export function grantRowsOf(levels: Definition["levels"]): ClassGrantRow[] {
  return levels.flatMap((level) =>
    byOrder(level.featureGrants).map((grant: StoredGrant) => ({
      ...grantRowOf({ ...grant, operation: grant.grantOperation, bindings: grant.bindings }),
      level: String(level.level),
      choiceKey: grant.choiceKey ?? "",
      isRequired: grant.isRequired,
    })),
  );
}

export function choiceRowOf(choice: StoredChoice): ChoiceRow {
  return {
    key: choice.key,
    choiceType: choice.choiceType as ChoiceType,
    level: text(choice.level),
    grantKey: choice.grantKey ?? "",
    minimum: String(choice.minimumSelections),
    maximum: String(choice.maximumSelections),
    countTrackKey: choice.countTrackKey ?? "",
    replacementPolicy: choice.replacementPolicy,
    filterTypes: [...(choice.optionFilter?.assetTypes ?? [])],
    options: choice.options.map((option) => ({ code: option.code, label: option.label, linkedAssetId: option.linkedAssetId })),
  };
}

export function trackRowsOf(tracks: Definition["progressionTracks"]): TrackRow[] {
  return byOrder(tracks).map((track) => ({
    key: track.key,
    label: track.label,
    valueType: track.valueType,
    unit: track.unit ?? "",
    values: Object.fromEntries(track.values.map((entry) => [entry.level, trackText(track.valueType, entry.value)])),
  }));
}

/** The definition parts of a stored class as the form's rows. */
export function definitionFormOf(item: FullClass): DefinitionForm {
  const subclass = item.choices.find((choice) => choice.choiceType === "SUBCLASS");
  return {
    primaryMode: item.primaryAbilities.combinationMode,
    primaryAbilities: [...item.primaryAbilities.abilities],
    proficiencies: byOrder(item.proficiencies).map((rule) => ({
      key: rule.key,
      acquisitionMode: rule.acquisitionMode,
      type: rule.proficiencyType,
      selectionMode: rule.selectionMode,
      choiceCount: text(rule.choiceCount),
      options: rule.options.map((option) => ({ code: option.code, assetId: option.assetId })),
    })),
    equipment: byOrder(item.startingEquipment).map((option) => ({
      key: option.code,
      name: option.name,
      optionType: option.optionType,
      currencyAmount: text(option.currencyAmount),
      currencyCode: option.currencyCode ?? "",
      entries: entriesOf(option.entries),
    })),
    tracks: trackRowsOf(item.progressionTracks),
    grants: grantRowsOf(item.levels),
    choices: byOrder(item.choices.filter((choice) => choice.choiceType !== "SUBCLASS")).map(choiceRowOf),
    subclassChoice: { key: subclass?.key ?? "subclass", replacementPolicy: subclass?.replacementPolicy ?? "NONE" },
    casting: castingOf(item.spellcasting),
    multiclassMode: item.multiclass.combinationMode,
    requirements: item.multiclass.abilityRequirements.map((requirement) => ({ ability: requirement.ability, minimum: String(requirement.minimum) })),
  };
}

export function blankDefinition(): DefinitionForm {
  return {
    primaryMode: "ALL",
    primaryAbilities: [],
    proficiencies: [],
    equipment: [],
    tracks: [],
    grants: [],
    choices: [],
    subclassChoice: { key: "subclass", replacementPolicy: "NONE" },
    casting: blankCasting(),
    multiclassMode: "ALL",
    requirements: [],
  };
}

// ---------------------------------------------------------------------------
// New rows
// ---------------------------------------------------------------------------

export const blankProficiency = (rows: readonly { key: string }[]): ProficiencyRow => ({
  key: freeKey("proficiency", rows),
  acquisitionMode: "STARTING_CLASS",
  type: "SKILL",
  selectionMode: "CHOOSE",
  choiceCount: "2",
  options: [],
});
export const blankEquipment = (rows: readonly { key: string }[]): EquipmentRow => ({
  key: freeKey("option", rows),
  name: String.fromCharCode(65 + Math.min(rows.length, 25)),
  optionType: "EQUIPMENT",
  currencyAmount: "",
  currencyCode: "",
  entries: [],
});
export const blankEntry = (rows: readonly { key: string }[]): EntryRow => ({
  key: freeKey("entry", rows),
  entryType: "FIXED_ITEM",
  itemAssetId: null,
  quantity: "1",
  orPrevious: false,
  choiceCount: "1",
  categories: [],
  codes: [],
});
export const blankTrack = (rows: readonly { key: string }[]): TrackRow => ({ key: freeKey("column", rows), label: "", valueType: "INTEGER", unit: "", values: {} });
export const blankChoice = (rows: readonly { key: string }[]): ChoiceRow => ({
  key: freeKey("choice", rows),
  choiceType: "SKILL_PROFICIENCY",
  level: "",
  grantKey: "",
  minimum: "1",
  maximum: "1",
  countTrackKey: "",
  replacementPolicy: "NONE",
  filterTypes: [],
  options: [],
});
export const blankChoiceOption = (options: readonly { code: string }[]) => ({
  code: freeKey("option", options.map((option) => ({ key: option.code }))),
  label: "",
  linkedAssetId: null as string | null,
});
export const blankSpellLevelRow = blankSpellLevel;

// ---------------------------------------------------------------------------
// The API's parts from the rows
// ---------------------------------------------------------------------------

/** A typed value of a column as the API takes it; null for empty or unreadable text (the checks name it). */
function trackValueOf(valueType: TrackRow["valueType"], typed: string): unknown {
  const value = typed.trim();
  if (!value) return null;
  if (valueType === "TEXT") return value;
  if (valueType === "DIE") {
    const match = /^(\d+)\s*[wWdD]\s*(\d+)$/.exec(value);
    return match ? { count: Number(match[1]), faces: Number(match[2]) } : null;
  }
  const number = numberOf(value);
  if (number === null || Number.isNaN(number)) return null;
  return valueType === "DISTANCE" ? { amount: number, unit: "ft" } : number;
}

/** The levels of a level-bound value up to the maximum level. */
const upTo = (maximum: number) => Array.from({ length: maximum }, (_, index) => index + 1);

export function spellcastingOf(casting: CastingForm, maximum: number) {
  if (casting.castingType === "NONE") return null;
  const pact = casting.castingType === "PACT";
  const unlock = numberOf(casting.unlockLevel) ?? 1;
  const count = (shown: boolean, value: string) => (shown ? numberOf(value) : null);
  const levels = upTo(maximum)
    .filter((level) => level >= unlock)
    .map((level) => {
      const row = casting.levels[level] ?? blankSpellLevel();
      const slots = pact ? [] : row.slots.slice(0, casting.slotGrades).map((slot) => numberOf(slot) ?? 0);
      // Trailing empty grades are no slots.
      while (slots.length && slots[slots.length - 1] === 0) slots.pop();
      return {
        level,
        cantripsKnown: count(casting.showCantrips, row.cantrips),
        spellsKnown: count(casting.showKnown, row.known),
        preparedSpells: count(casting.showPrepared, row.prepared),
        spellSlots: slots,
        pactSlots: pact ? numberOf(row.pactSlots) : null,
        pactSlotLevel: pact ? numberOf(row.pactSlotLevel) : null,
      };
    })
    .filter((entry) => entry.cantripsKnown !== null || entry.spellsKnown !== null || entry.preparedSpells !== null || entry.spellSlots.length || entry.pactSlots !== null);
  return {
    castingType: casting.castingType,
    spellcastingAbility: casting.ability || null,
    unlockLevel: unlock,
    preparationMode: casting.preparationMode,
    spellListAssetId: casting.spellListAssetId,
    ritualMode: casting.ritualMode || null,
    multiclassNumerator: pact ? null : numberOf(casting.numerator),
    multiclassDenominator: pact ? null : numberOf(casting.denominator),
    multiclassRounding: pact ? null : casting.rounding || null,
    levels,
  };
}

/** Consecutive entries marked "or the one before" share a group of alternatives. */
function entriesFor(entries: readonly EntryRow[]) {
  let group = 0;
  return entries.map((entry, index) => {
    const next = entries[index + 1];
    const grouped = entry.orPrevious || !!next?.orPrevious;
    if (!entry.orPrevious) group += 1;
    const fixed = entry.entryType === "FIXED_ITEM";
    return {
      entryType: entry.entryType,
      itemAssetId: fixed ? entry.itemAssetId : null,
      quantity: numberOf(entry.quantity) ?? 1,
      choiceGroup: grouped ? `group_${group}` : null,
      choiceCount: fixed ? null : numberOf(entry.choiceCount),
      typedFilter: fixed ? null : { categories: entry.categories, codes: entry.codes },
    };
  });
}

/** The definition parts as the API takes them; `maximum` is the class's maximum level. */
/** The grants of each of the levels (a class: every level, a subclass: those with grants). */
export function levelsOf(grants: readonly ClassGrantRow[], levels: readonly number[]) {
  return levels.map((level) => ({
    level,
    featureGrants: grants
      .filter((row) => numberOf(row.level) === level)
      .map((row, displayOrder) => ({
        key: row.key,
        featureAssetId: row.featureAssetId ?? "",
        grantOperation: row.operation,
        targetFeatureAssetId: grantOf(row, displayOrder).targetFeatureAssetId,
        isRequired: row.isRequired,
        choiceKey: row.choiceKey || null,
        displayOrder,
        bindings: row.bindings.map(classBindingOf),
      })),
  }));
}

/** The choices; one tied to a grant takes the grant's level. Orders start at `firstOrder`. */
export function choicesOf(rows: readonly ChoiceRow[], grants: readonly ClassGrantRow[], firstOrder = 0) {
  const grantLevel = new Map(grants.map((row) => [row.key, numberOf(row.level)]));
  return rows.map((row, index) => {
    const allowed = CHOICE_ASSET_TYPES[row.choiceType] as readonly string[];
    const filter = row.filterTypes.filter((type) => allowed.includes(type));
    return {
      key: row.key,
      level: row.grantKey ? (grantLevel.get(row.grantKey) ?? null) : numberOf(row.level),
      grantKey: row.grantKey || null,
      choiceType: row.choiceType,
      minimumSelections: numberOf(row.minimum) ?? 0,
      maximumSelections: numberOf(row.maximum) ?? 1,
      countTrackKey: row.countTrackKey || null,
      replacementPolicy: row.replacementPolicy,
      optionFilter: filter.length ? { assetTypes: filter as never } : null,
      displayOrder: index + firstOrder,
      options: row.options.map((option) => ({
        code: option.code,
        label: option.label.trim(),
        linkedAssetId: allowed.length ? option.linkedAssetId : null,
      })),
    };
  });
}

/** The columns with their values up to the maximum level. */
export function tracksOf(rows: readonly TrackRow[], maximum: number) {
  return rows.map((row, displayOrder) => ({
    key: row.key,
    label: row.label.trim(),
    valueType: row.valueType,
    unit: row.valueType === "DISTANCE" || row.valueType === "DIE" ? null : row.unit.trim() || null,
    displayOrder,
    values: upTo(maximum).flatMap((level) => {
      const value = trackValueOf(row.valueType, row.values[level] ?? "");
      return value === null ? [] : [{ level, value }];
    }),
  }));
}

export function definitionOf(form: DefinitionForm, maximum: number, subclassLevel: number): Definition & { primaryAbilities: FullClass["primaryAbilities"] } {
  const levels = levelsOf(form.grants, upTo(maximum));
  const choices: Definition["choices"] = [
    {
      key: form.subclassChoice.key,
      level: subclassLevel,
      grantKey: null,
      choiceType: "SUBCLASS",
      minimumSelections: 1,
      maximumSelections: 1,
      countTrackKey: null,
      replacementPolicy: form.subclassChoice.replacementPolicy,
      optionFilter: { assetTypes: ["SUBCLASS"] },
      displayOrder: 0,
      options: [],
    },
    ...choicesOf(form.choices, form.grants, 1),
  ];
  return {
    primaryAbilities: { combinationMode: form.primaryMode, abilities: ABILITIES.filter((ability) => form.primaryAbilities.includes(ability)) },
    proficiencies: form.proficiencies.map((row, displayOrder) => ({
      key: row.key,
      acquisitionMode: row.acquisitionMode,
      proficiencyType: row.type,
      selectionMode: row.selectionMode,
      choiceCount: row.selectionMode === "CHOOSE" ? numberOf(row.choiceCount) : null,
      displayOrder,
      options: row.options.map((option) => ({ code: option.code, assetId: option.code ? null : option.assetId })),
    })),
    startingEquipment: form.equipment.map((row, displayOrder) => {
      const money = row.optionType !== "EQUIPMENT";
      return {
        code: row.key,
        name: row.name.trim(),
        optionType: row.optionType,
        currencyAmount: money ? numberOf(row.currencyAmount) : null,
        currencyCode: money ? row.currencyCode || null : null,
        displayOrder,
        entries: row.optionType === "CURRENCY" ? [] : entriesFor(row.entries),
      };
    }),
    progressionTracks: tracksOf(form.tracks, maximum),
    levels,
    choices,
    spellcasting: spellcastingOf(form.casting, maximum),
    multiclass: {
      combinationMode: form.multiclassMode,
      abilityRequirements: form.requirements.map((row) => ({ ability: row.ability, minimum: numberOf(row.minimum) ?? 0 })),
    },
  } as never;
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

export type Issue = { key: string; params?: Record<string, number> };
type Add = (path: string, issue: Issue | null) => void;

export const whole = (value: string, min: number, max: number, required = true): Issue | null => {
  const number = numberOf(value);
  if (number === null) return required ? { key: "required" } : null;
  if (Number.isNaN(number) || !Number.isInteger(number)) return { key: "wholeNumber" };
  return number < min || number > max ? { key: "range", params: { min, max } } : null;
};
const label = (value: string, max: number, required = true): Issue | null => {
  const trimmed = value.trim();
  if (!trimmed) return required ? { key: "required" } : null;
  return trimmed.length > max ? { key: "tooLong", params: { max } } : null;
};

export function checkProficiencies(rows: readonly ProficiencyRow[], add: Add): void {
  rows.forEach((row, index) => {
    const at = `proficiencies.${index}`;
    if (!row.options.length) add(`${at}.options`, { key: "optionsRequired" });
    row.options.forEach((option, optionIndex) => {
      if (!option.code && !option.assetId) add(`${at}.options.${optionIndex}`, { key: "required" });
    });
    const keys = row.options.map((option) => option.code ?? option.assetId ?? "").filter(Boolean);
    if (new Set(keys).size !== keys.length) add(`${at}.options`, { key: "optionsUnique" });
    if (row.selectionMode === "CHOOSE") {
      add(`${at}.choiceCount`, whole(row.choiceCount, 1, 50));
      const count = numberOf(row.choiceCount);
      if (count !== null && row.options.length && count > row.options.length) add(`${at}.choiceCount`, { key: "moreThanOptions" });
    }
  });
}

export function checkEquipment(rows: readonly EquipmentRow[], add: Add): void {
  rows.forEach((row, index) => {
    const at = `equipment.${index}`;
    add(`${at}.name`, label(row.name, 160));
    if (row.optionType !== "EQUIPMENT") {
      add(`${at}.currencyAmount`, whole(row.currencyAmount, 1, 100_000));
      if (!row.currencyCode) add(`${at}.currencyCode`, { key: "required" });
    }
    if (row.optionType === "CURRENCY") return;
    if (!row.entries.length) add(`${at}.entries`, { key: "entriesRequired" });
    row.entries.forEach((entry, entryIndex) => {
      const entryAt = `${at}.entries.${entryIndex}`;
      add(`${entryAt}.quantity`, whole(entry.quantity, 1, 1_000));
      if (entry.entryType === "FIXED_ITEM") {
        if (!entry.itemAssetId) add(`${entryAt}.itemAssetId`, { key: "required" });
        return;
      }
      add(`${entryAt}.choiceCount`, whole(entry.choiceCount, 1, 50));
      if (!entry.categories.length && !entry.codes.length) add(`${entryAt}.categories`, { key: "categoriesRequired" });
    });
  });
}

export function checkTracks(rows: readonly TrackRow[], maximum: number, add: Add): void {
  rows.forEach((row, index) => {
    const at = `tracks.${index}`;
    add(`${at}.label`, label(row.label, 160));
    add(`${at}.unit`, label(row.unit, 20, false));
    for (const level of upTo(maximum)) {
      const typed = (row.values[level] ?? "").trim();
      if (!typed) continue;
      const value = trackValueOf(row.valueType, typed);
      const path = `${at}.values.${level}`;
      if (value === null) add(path, { key: row.valueType === "DIE" ? "die" : "number" });
      else if (row.valueType === "TEXT" && typed.length > 200) add(path, { key: "tooLong", params: { max: 200 } });
      else if (row.valueType === "DIE") {
        const die = value as { count: number; faces: number };
        if (die.count < 1 || die.count > 100 || !(DIE_FACES as readonly number[]).includes(die.faces)) add(path, { key: "die" });
      } else if (row.valueType === "INTEGER") add(path, whole(typed, -1_000_000, 1_000_000));
      else if (row.valueType === "BONUS") add(path, whole(typed, -100, 100));
      else if (row.valueType === "DISTANCE" && ((value as { amount: number }).amount < 0 || (value as { amount: number }).amount > 100_000))
        add(path, { key: "range", params: { min: 0, max: 100_000 } });
    }
  });
}

export function checkChoices(rows: readonly ChoiceRow[], grants: readonly ClassGrantRow[], maximum: number, add: Add, minimumLevel = 1): void {
  const grantKeys = new Set(grants.map((grant) => grant.key));
  rows.forEach((row, index) => {
    const at = `choices.${index}`;
    if (row.grantKey && !grantKeys.has(row.grantKey)) add(`${at}.grantKey`, { key: "unknownGrant" });
    if (!row.grantKey) add(`${at}.level`, whole(row.level, minimumLevel, maximum, false));
    add(`${at}.minimum`, whole(row.minimum, 0, 50));
    add(`${at}.maximum`, whole(row.maximum, 1, 50));
    const minimum = numberOf(row.minimum);
    const maximumSelections = numberOf(row.maximum);
    if (minimum !== null && maximumSelections !== null && minimum > maximumSelections) add(`${at}.minimum`, { key: "minimumAboveMaximum" });
    const filtered = row.filterTypes.some((type) => (CHOICE_ASSET_TYPES[row.choiceType] as readonly string[]).includes(type));
    if (!filtered && !row.options.length) add(`${at}.options`, { key: "choiceOptionsRequired" });
    else if (!filtered && minimum !== null && row.options.length < minimum) add(`${at}.options`, { key: "fewerOptionsThanMinimum" });
    row.options.forEach((option, optionIndex) => add(`${at}.options.${optionIndex}.label`, label(option.label, 160)));
  });
}

export function checkCasting(casting: CastingForm, maximum: number, add: Add, minimumLevel = 1): void {
  if (casting.castingType === "NONE") return;
  if (!casting.ability) add("casting.ability", { key: "required" });
  add("casting.unlockLevel", whole(casting.unlockLevel, minimumLevel, maximum));
  if (casting.castingType !== "PACT") {
    add("casting.numerator", whole(casting.numerator, 1, 10));
    add("casting.denominator", whole(casting.denominator, 1, 10));
    const numerator = numberOf(casting.numerator);
    const denominator = numberOf(casting.denominator);
    if (numerator !== null && denominator !== null && numerator > denominator) add("casting.numerator", { key: "shareAboveOne" });
    if (!casting.rounding) add("casting.rounding", { key: "required" });
  }
  const unlock = numberOf(casting.unlockLevel) ?? 1;
  for (const level of upTo(maximum).filter((value) => value >= unlock)) {
    const row = casting.levels[level];
    if (!row) continue;
    const at = `casting.levels.${level}`;
    if (casting.showCantrips) add(`${at}.cantrips`, whole(row.cantrips, 0, 100, false));
    if (casting.showKnown) add(`${at}.known`, whole(row.known, 0, 100, false));
    if (casting.showPrepared) add(`${at}.prepared`, whole(row.prepared, 0, 100, false));
    if (casting.castingType === "PACT") {
      add(`${at}.pactSlots`, whole(row.pactSlots, 1, 10, false));
      add(`${at}.pactSlotLevel`, whole(row.pactSlotLevel, 1, 9, false));
      if (!row.pactSlots.trim() !== !row.pactSlotLevel.trim()) add(`${at}.pactSlots`, { key: "pactBoth" });
    } else {
      row.slots.slice(0, casting.slotGrades).forEach((slot, grade) => add(`${at}.slots.${grade}`, whole(slot, 0, 20, false)));
    }
  }
}

/** Grant rows: unique keys, a level in range, a known condition choice, the grant's own rules. */
export function checkGrantRows(rows: readonly ClassGrantRow[], choices: readonly ChoiceRow[], levels: { minimum: number; maximum: number }, add: Add): void {
  const choiceKeys = new Set(choices.map((choice) => choice.key));
  const keys = new Set<string>();
  rows.forEach((row, index) => {
    const at = (field: string) => `grants.${index}.${field}`;
    if (keys.has(row.key)) add(`grants.${index}`, { key: "duplicate" });
    keys.add(row.key);
    add(at("level"), whole(row.level, levels.minimum, levels.maximum));
    if (row.choiceKey && !choiceKeys.has(row.choiceKey)) add(at("choiceKey"), { key: "unknownChoice" });
    checkGrant(row, at, add);
  });
}

export function checkMulticlass(rows: DefinitionForm["requirements"], add: Add): void {
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    add(`requirements.${index}.minimum`, whole(row.minimum, 1, 30));
    if (seen.has(row.ability)) add(`requirements.${index}.ability`, { key: "duplicate" });
    seen.add(row.ability);
  });
}

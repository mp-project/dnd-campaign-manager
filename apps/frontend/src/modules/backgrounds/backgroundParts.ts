import { type Ability, CURRENCIES } from "@/core/rules/vocabulary";
import { freeKey, numberOf } from "@/core/ui/formRows";

import type { FullBackground } from "./api";

/**
 * The parts of a background as the editor's form holds them (numbers as typed text), the way back
 * to what the API stores, and the API's rules for each part as issues by path
 * (`proficiencyGrants.0.choiceCount`). The edition rules (2024: abilities distributed, origin
 * feats, no customizing) come with `edition`, the year of the campaign's ruleset.
 */

/** From this edition on, backgrounds distribute +3 and offer origin feats (as the API decides). */
export const EDITION_2024 = 2024;
const PART_MAX = 30;
const LABEL_MAX = 160;
const SECTION_MAX = 20_000;
const PROMPT_MAX = 1_000;

type Stored = FullBackground;
type AbilityRule = Stored["abilityRule"];
type ProficiencyGrant = Stored["proficiencyGrants"][number];
type FeatGrant = Stored["featGrants"][number];
type EquipmentOption = Stored["equipmentOptions"][number];
type PromptTable = Stored["promptTables"][number];
export type FeatCategory = NonNullable<FeatGrant["optionFilter"]>["categories"][number];
export type ItemCategory = NonNullable<EquipmentOption["entries"][number]["choiceFilter"]>["categories"][number];
export type ToolCategory = NonNullable<EquipmentOption["entries"][number]["choiceFilter"]>["toolCategories"][number];

const ABILITY_MODES = ["NONE", "FIXED", "CHOOSE_2024"] as const satisfies readonly AbilityRule["mode"][];
export const PROFICIENCY_TYPES = ["SKILL", "TOOL", "LANGUAGE"] as const satisfies readonly ProficiencyGrant["type"][];
export const SELECTION_MODES = ["FIXED", "CHOOSE"] as const satisfies readonly ProficiencyGrant["selectionMode"][];
export const OPTION_TYPES = ["EQUIPMENT", "MIXED", "CURRENCY"] as const satisfies readonly EquipmentOption["optionType"][];
export const PROMPT_TYPES = ["PERSONALITY_TRAIT", "IDEAL", "BOND", "FLAW", "OTHER"] as const satisfies readonly PromptTable["promptType"][];
export const ROLL_DICE = [4, 6, 8, 10, 12, 20, 100] as const;

/** The ability modes the edition allows (null: unknown, all). */
export function abilityModesFor(edition: number | null): readonly AbilityRule["mode"][] {
  if (edition === null) return ABILITY_MODES;
  return edition >= EDITION_2024 ? ["CHOOSE_2024"] : ["NONE", "FIXED"];
}

type IncreaseRow = { ability: Ability; amount: "1" | "2" };
export type AbilitiesForm = {
  mode: AbilityRule["mode"];
  increases: IncreaseRow[];
  /** The three abilities of the 2024 rule, in the order chosen. */
  allowed: [string, string, string];
};

/** One option of a proficiency: a code (skill, language, a tool by name) or a tool item. */
type ProficiencyOptionRow = { code: string | null; assetId: string | null };
export type ProficiencyRow = {
  key: string;
  type: ProficiencyGrant["type"];
  selectionMode: ProficiencyGrant["selectionMode"];
  choiceCount: string;
  options: ProficiencyOptionRow[];
};

export type FeatGrantRow = {
  key: string;
  selectionMode: FeatGrant["selectionMode"];
  featAssetId: string | null;
  categories: FeatCategory[];
  /** Feats a choice is limited to; none: every feat of the categories. */
  featAssetIds: (string | null)[];
};

export type EntryRow = {
  key: string;
  /** A fixed item, or one the character picks by category. */
  kind: "ITEM" | "CHOICE";
  itemAssetId: string | null;
  quantity: string;
  categories: ItemCategory[];
  toolCategories: ToolCategory[];
  /** Items a choice is limited to, as stored; the editor keeps them. */
  itemAssetIds: string[];
};
export type EquipmentRow = {
  key: string;
  name: string;
  optionType: EquipmentOption["optionType"];
  /** Coins per currency as typed. */
  currency: Record<(typeof CURRENCIES)[number], string>;
  entries: EntryRow[];
};

type PromptOptionRow = { rollMin: string; rollMax: string; text: string };
export type TableRow = {
  key: string;
  promptType: PromptTable["promptType"];
  title: string;
  /** Sides of the die as text; "" for a table without rolls. */
  rollDie: string;
  options: PromptOptionRow[];
};

export type SectionRow = { key: string; title: string; content: string; gmOnly: boolean };

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);
const noCoins = () => Object.fromEntries(CURRENCIES.map((currency) => [currency, ""])) as EquipmentRow["currency"];

// ---------------------------------------------------------------------------
// Stored → rows
// ---------------------------------------------------------------------------

export function abilitiesOf(rule: AbilityRule): AbilitiesForm {
  if (rule.mode === "FIXED") {
    return { mode: "FIXED", increases: rule.increases.map((increase) => ({ ability: increase.ability, amount: increase.amount === 2 ? "2" : "1" })), allowed: ["", "", ""] };
  }
  if (rule.mode === "CHOOSE_2024") {
    const [a = "", b = "", c = ""] = rule.allowedAbilities;
    return { mode: "CHOOSE_2024", increases: [], allowed: [a, b, c] };
  }
  return { mode: "NONE", increases: [], allowed: ["", "", ""] };
}

export function rowsOf(background: Stored) {
  return {
    proficiencyGrants: byOrder(background.proficiencyGrants).map(
      (grant): ProficiencyRow => ({
        key: grant.key,
        type: grant.type,
        selectionMode: grant.selectionMode,
        choiceCount: text(grant.choiceCount),
        options: grant.options.map((option) => ({ code: option.code, assetId: option.assetId })),
      }),
    ),
    featGrants: byOrder(background.featGrants).map(
      (grant): FeatGrantRow => ({
        key: grant.key,
        selectionMode: grant.selectionMode,
        featAssetId: grant.featAssetId,
        categories: [...(grant.optionFilter?.categories ?? [])],
        featAssetIds: [...(grant.optionFilter?.featAssetIds ?? [])],
      }),
    ),
    equipmentOptions: byOrder(background.equipmentOptions).map(
      (option): EquipmentRow => ({
        key: option.code,
        name: option.name,
        optionType: option.optionType,
        currency: { ...noCoins(), ...Object.fromEntries(Object.entries(option.currency ?? {}).map(([currency, amount]) => [currency, text(amount)])) },
        entries: option.entries.map((entry) => ({
          key: entry.key,
          kind: entry.itemAssetId ? "ITEM" : "CHOICE",
          itemAssetId: entry.itemAssetId,
          quantity: String(entry.quantity),
          categories: [...(entry.choiceFilter?.categories ?? [])],
          toolCategories: [...(entry.choiceFilter?.toolCategories ?? [])],
          itemAssetIds: [...(entry.choiceFilter?.itemAssetIds ?? [])],
        })),
      }),
    ),
    promptTables: byOrder(background.promptTables).map(
      (table): TableRow => ({
        key: table.key,
        promptType: table.promptType,
        title: table.title,
        rollDie: text(table.rollDie),
        options: table.options.map((option) => ({ rollMin: text(option.rollMin), rollMax: text(option.rollMax), text: option.text })),
      }),
    ),
    sections: byOrder(background.sections).map((section): SectionRow => ({ key: section.key, title: section.title, content: section.content, gmOnly: section.gmOnly })),
  };
}

// ---------------------------------------------------------------------------
// New rows
// ---------------------------------------------------------------------------

/** Grant keys are unique across proficiency, feat and feature grants: pass all of them. */
export const blankProficiency = (keys: readonly { key: string }[]): ProficiencyRow => ({
  key: freeKey("proficiency", keys),
  type: "SKILL",
  selectionMode: "FIXED",
  choiceCount: "1",
  options: [],
});
/** 2024: the origin feat; before: any feat of the ruleset to choose. */
export const blankFeatGrant = (keys: readonly { key: string }[], categories: readonly FeatCategory[]): FeatGrantRow => ({
  key: freeKey("feat", keys),
  selectionMode: "FIXED",
  featAssetId: null,
  categories: [...categories],
  featAssetIds: [],
});
export const blankEntry = (rows: readonly EntryRow[]): EntryRow => ({
  key: freeKey("entry", rows),
  kind: "ITEM",
  itemAssetId: null,
  quantity: "1",
  categories: [],
  toolCategories: [],
  itemAssetIds: [],
});
/** Options are named A, B, C … as in the rules. */
export const blankEquipment = (rows: readonly EquipmentRow[]): EquipmentRow => ({
  key: freeKey("option", rows),
  name: String.fromCharCode(65 + Math.min(rows.length, 25)),
  optionType: "EQUIPMENT",
  currency: noCoins(),
  entries: [],
});
export const blankTable = (rows: readonly TableRow[]): TableRow => ({ key: freeKey("table", rows), promptType: "PERSONALITY_TRAIT", title: "", rollDie: "", options: [] });
export const blankSection = (rows: readonly SectionRow[]): SectionRow => ({ key: freeKey("section", rows), title: "", content: "", gmOnly: false });

/**
 * Every result of the die split over the options in order, as evenly as it goes (the earlier
 * options take the rest): four options on a d6 are 1–2, 3–4, 5, 6.
 */
export function spreadRolls(table: TableRow): void {
  const die = numberOf(table.rollDie);
  const count = table.options.length;
  if (!die || !count || count > die) return;
  let next = 1;
  table.options.forEach((option, index) => {
    const size = Math.floor(die / count) + (index < die % count ? 1 : 0);
    option.rollMin = String(next);
    option.rollMax = String(next + size - 1);
    next += size;
  });
}

// ---------------------------------------------------------------------------
// Rows → stored
// ---------------------------------------------------------------------------

export function abilityRuleOf(form: AbilitiesForm): AbilityRule {
  if (form.mode === "FIXED") return { mode: "FIXED", increases: form.increases.map((row) => ({ ability: row.ability, amount: Number(row.amount) })) };
  if (form.mode === "CHOOSE_2024") return { mode: "CHOOSE_2024", allowedAbilities: form.allowed.filter(Boolean) as Ability[], totalIncrease: 3, maximumPerAbility: 2 };
  return { mode: "NONE" };
}

export const proficiencyOf = (row: ProficiencyRow, displayOrder: number): ProficiencyGrant => ({
  key: row.key,
  type: row.type,
  selectionMode: row.selectionMode,
  choiceCount: row.selectionMode === "CHOOSE" ? numberOf(row.choiceCount) : null,
  displayOrder,
  // Only tools name items.
  options: row.options.filter((option) => option.code || (row.type === "TOOL" && option.assetId)).map((option) => (row.type === "TOOL" && option.assetId ? { code: null, assetId: option.assetId } : { code: option.code, assetId: null })),
});

export const featGrantOf = (row: FeatGrantRow, displayOrder: number): FeatGrant =>
  row.selectionMode === "FIXED"
    ? { key: row.key, selectionMode: "FIXED", featAssetId: row.featAssetId, optionFilter: null, displayOrder }
    : {
        key: row.key,
        selectionMode: "CHOOSE",
        featAssetId: null,
        optionFilter: { categories: [...row.categories], featAssetIds: row.featAssetIds.filter((id): id is string => !!id) },
        displayOrder,
      };

export function equipmentOf(row: EquipmentRow, displayOrder: number): EquipmentOption {
  const coins = Object.fromEntries(
    CURRENCIES.flatMap((currency) => {
      const amount = numberOf(row.currency[currency]);
      return amount ? [[currency, amount] as const] : [];
    }),
  );
  return {
    code: row.key,
    name: row.name.trim(),
    optionType: row.optionType,
    // A package without coins has none, one without items has no entries.
    currency: row.optionType === "EQUIPMENT" || Object.keys(coins).length === 0 ? null : coins,
    displayOrder,
    entries:
      row.optionType === "CURRENCY"
        ? []
        : row.entries.map((entry) => ({
            key: entry.key,
            itemAssetId: entry.kind === "ITEM" ? entry.itemAssetId : null,
            quantity: numberOf(entry.quantity) ?? 1,
            choiceFilter:
              entry.kind === "CHOICE" ? { categories: [...entry.categories], toolCategories: [...entry.toolCategories], itemAssetIds: [...entry.itemAssetIds] } : null,
          })),
  };
}

export function tableOf(row: TableRow, displayOrder: number): PromptTable {
  const die = numberOf(row.rollDie);
  return {
    key: row.key,
    promptType: row.promptType,
    title: row.title.trim(),
    rollDie: die,
    displayOrder,
    // Without a die the options carry no range.
    options: row.options.map((option) => ({
      rollMin: die ? numberOf(option.rollMin) : null,
      rollMax: die ? numberOf(option.rollMax) : null,
      text: option.text.trim(),
    })),
  };
}

export const sectionOf = (row: SectionRow, displayOrder: number) => ({
  key: row.key,
  title: row.title.trim(),
  content: row.content.trim(),
  gmOnly: row.gmOnly,
  displayOrder,
});

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/** Message keys of the checks (`backgrounds.editor.errors.<key>`) with their parameters. */
export type Issue = { key: string; params?: Record<string, number> };
type Add = (path: string, issue: Issue | null) => void;

const required: Issue = { key: "required" };
const whole = (value: number | null, min: number, max: number): Issue | null =>
  value !== null && (!Number.isInteger(value) || value < min || value > max) ? { key: "range", params: { min, max } } : null;
const tooLong = (value: string, max: number): Issue | null => (value.length > max ? { key: "tooLong", params: { max } } : null);
const label = (value: string, max = LABEL_MAX): Issue | null => (value.trim() ? tooLong(value.trim(), max) : required);
const rowsMax = (rows: readonly unknown[], max: number, path: string, add: Add) => {
  if (rows.length > max) add(path, { key: "rowsMax", params: { max } });
};

export function checkAbilities(form: AbilitiesForm, edition: number | null, add: Add): void {
  if (!abilityModesFor(edition).includes(form.mode)) add("abilityMode", { key: form.mode === "CHOOSE_2024" ? "abilityChooseBefore2024" : "abilityChooseFrom2024" });
  if (form.mode === "FIXED") {
    if (!form.increases.length) add("abilities", { key: "increasesNeeded" });
    const seen = new Set<string>();
    form.increases.forEach((row, index) => {
      if (seen.has(row.ability)) add(`abilities.${index}.ability`, { key: "duplicate" });
      seen.add(row.ability);
    });
  }
  if (form.mode === "CHOOSE_2024") {
    form.allowed.forEach((ability, index) => {
      if (!ability) add(`abilities.${index}.allowed`, required);
      else if (form.allowed.indexOf(ability) !== index) add(`abilities.${index}.allowed`, { key: "duplicate" });
    });
  }
}

export function checkProficiencies(rows: readonly ProficiencyRow[], add: Add): void {
  rowsMax(rows, PART_MAX, "proficiencyGrants", add);
  rows.forEach((row, index) => {
    const at = `proficiencyGrants.${index}`;
    const options = row.options.filter((option) => option.code || option.assetId);
    if (row.selectionMode === "FIXED" && !options.length) add(`${at}.options`, { key: "optionsNeeded" });
    if (row.selectionMode === "CHOOSE") {
      const count = numberOf(row.choiceCount);
      add(`${at}.choiceCount`, count === null ? required : whole(count, 1, 10));
      if (count !== null && options.length && count > options.length) add(`${at}.choiceCount`, { key: "countAboveOptions", params: { count: options.length } });
    }
    rowsMax(row.options, 50, `${at}.options`, add);
    const seen = new Set<string>();
    row.options.forEach((option, optionIndex) => {
      const value = option.assetId ?? option.code;
      if (!value) add(`${at}.options.${optionIndex}`, required);
      else if (seen.has(value)) add(`${at}.options.${optionIndex}`, { key: "duplicate" });
      if (value) seen.add(value);
    });
  });
}

export function checkFeatGrants(rows: readonly FeatGrantRow[], edition: number | null, add: Add): void {
  rowsMax(rows, 5, "featGrants", add);
  const fixed = new Set<string>();
  rows.forEach((row, index) => {
    const at = `featGrants.${index}`;
    if (row.selectionMode === "FIXED") {
      if (!row.featAssetId) add(`${at}.featAssetId`, required);
      else if (fixed.has(row.featAssetId)) add(`${at}.featAssetId`, { key: "duplicate" });
      if (row.featAssetId) fixed.add(row.featAssetId);
      return;
    }
    if (!row.categories.length) add(`${at}.categories`, { key: "categoriesNeeded" });
    else if (edition !== null && edition >= EDITION_2024 && row.categories.some((category) => category !== "ORIGIN")) add(`${at}.categories`, { key: "originOnly" });
    const named = row.featAssetIds.filter(Boolean);
    if (new Set(named).size !== named.length) add(`${at}.featAssetIds`, { key: "duplicate" });
  });
}

export function checkEquipment(rows: readonly EquipmentRow[], add: Add): void {
  rowsMax(rows, 10, "equipmentOptions", add);
  rows.forEach((row, index) => {
    const at = `equipmentOptions.${index}`;
    add(`${at}.name`, label(row.name));
    let coins = 0;
    for (const currency of CURRENCIES) {
      const amount = numberOf(row.currency[currency]);
      if (row.optionType !== "EQUIPMENT" && amount !== null) {
        add(`${at}.currency.${currency}`, whole(amount, 1, 100_000));
        coins += 1;
      }
    }
    if (row.optionType !== "EQUIPMENT" && !coins) add(`${at}.currency`, { key: "coinsNeeded" });
    if (row.optionType === "CURRENCY") return;
    if (!row.entries.length) add(`${at}.entries`, { key: "entriesNeeded" });
    rowsMax(row.entries, PART_MAX, `${at}.entries`, add);
    row.entries.forEach((entry, entryIndex) => {
      const where = `${at}.entries.${entryIndex}`;
      const quantity = numberOf(entry.quantity);
      add(`${where}.quantity`, quantity === null ? required : whole(quantity, 1, 1_000));
      if (entry.kind === "ITEM" && !entry.itemAssetId) add(`${where}.itemAssetId`, required);
      if (entry.kind === "CHOICE" && entry.categories.length + entry.toolCategories.length + entry.itemAssetIds.length === 0) {
        add(`${where}.categories`, { key: "filterNeeded" });
      }
    });
  });
}

export function checkTables(rows: readonly TableRow[], add: Add): void {
  rowsMax(rows, PART_MAX, "promptTables", add);
  rows.forEach((row, index) => {
    const at = `promptTables.${index}`;
    add(`${at}.title`, label(row.title));
    if (!row.options.length) add(`${at}.options`, { key: "optionsNeeded" });
    rowsMax(row.options, 100, `${at}.options`, add);
    const die = numberOf(row.rollDie);
    const covered = new Array<number>((die ?? 0) + 1).fill(0);
    let complete = true;
    row.options.forEach((option, optionIndex) => {
      const where = `${at}.options.${optionIndex}`;
      add(`${where}.text`, label(option.text, PROMPT_MAX));
      if (!die) return;
      const min = numberOf(option.rollMin);
      const max = numberOf(option.rollMax);
      add(`${where}.rollMin`, min === null ? required : whole(min, 1, die));
      add(`${where}.rollMax`, max === null ? required : whole(max, 1, die));
      if (min === null || max === null || !Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max > die) {
        complete = false;
        return;
      }
      if (max < min) add(`${where}.rollMax`, { key: "minAboveMax" });
      for (let roll = min; roll <= max; roll += 1) covered[roll] = (covered[roll] ?? 0) + 1;
    });
    if (!die || !complete || !row.options.length) return;
    if (covered.slice(1).some((count) => count > 1)) add(`${at}.options`, { key: "rollsOverlap" });
    else if (covered.slice(1).some((count) => count === 0)) add(`${at}.options`, { key: "rollsGap", params: { die } });
  });
}

export function checkSections(rows: readonly SectionRow[], add: Add): void {
  rowsMax(rows, PART_MAX, "sections", add);
  rows.forEach((row, index) => {
    add(`sections.${index}.title`, label(row.title));
    add(`sections.${index}.content`, label(row.content, SECTION_MAX));
  });
}

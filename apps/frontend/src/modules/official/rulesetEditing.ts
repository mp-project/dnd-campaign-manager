import type { CreateRulesetBody, OfficialRuleset, RulesetTables, UpdateRulesetBody } from "./api";

export const LEVELS = 20;
export const SLOT_LEVELS = 9;

/** One character level: proficiency bonus and the experience it starts at (empty: none, as with milestones). */
type LevelRow = { proficiencyBonus: string; experienceThreshold: string };

/** A new ruleset as typed: numbers as text, tables as grids (slots by caster level, then slot level). */
export type RulesetForm = {
  code: string;
  name: string;
  editionYear: string;
  licenseCode: string;
  description: string;
  attribution: string;
  levels: LevelRow[];
  slots: string[][];
};

export type RulesetErrorKey = "code" | "name" | "editionYear" | "licenseCode" | "description" | "attribution" | "levels" | "slots";
export type RulesetErrors = Partial<Record<RulesetErrorKey, "required" | "invalid" | "tooLong">>;

const CODE = /^[A-Z0-9_]+$/;

/** The usual bonus of a level: +2, one more every four levels. */
export function usualProficiencyBonus(level: number): number {
  return 2 + Math.floor((level - 1) / 4);
}

export function blankRulesetForm(): RulesetForm {
  return {
    code: "",
    name: "",
    editionYear: "",
    licenseCode: "",
    description: "",
    attribution: "",
    levels: Array.from({ length: LEVELS }, (_, index) => ({ proficiencyBonus: String(usualProficiencyBonus(index + 1)), experienceThreshold: "" })),
    slots: Array.from({ length: LEVELS }, () => Array.from({ length: SLOT_LEVELS }, () => "")),
  };
}

/** The form's tables replaced by another ruleset's (the texts stay). */
export function withTables(form: RulesetForm, tables: RulesetTables): RulesetForm {
  const blank = blankRulesetForm();
  const levels = blank.levels.map((row, index) => {
    const found = tables.levelProgressions.find((entry) => entry.characterLevel === index + 1);
    return found
      ? { proficiencyBonus: String(found.proficiencyBonus), experienceThreshold: found.experienceThreshold === null ? "" : String(found.experienceThreshold) }
      : row;
  });
  const slots = blank.slots.map((row, casterIndex) =>
    row.map((_, slotIndex) => {
      const found = tables.spellSlotProgressions.find((entry) => entry.casterLevel === casterIndex + 1 && entry.slotLevel === slotIndex + 1);
      return found ? String(found.slotCount) : "";
    }),
  );

  return { ...form, levels, slots };
}

const wholeNumber = (value: string, min: number) => /^\d+$/.test(value.trim()) && Number(value) >= min;

/** The DTO's rules at the fields. */
export function checkRuleset(form: RulesetForm): RulesetErrors {
  const errors: RulesetErrors = {};
  const code = form.code.trim();
  const year = Number(form.editionYear);

  if (!code) errors.code = "required";
  else if (code.length > 40) errors.code = "tooLong";
  else if (!CODE.test(code)) errors.code = "invalid";
  if (!form.name.trim()) errors.name = "required";
  else if (form.name.trim().length > 120) errors.name = "tooLong";
  if (!form.editionYear.trim()) errors.editionYear = "required";
  else if (!/^\d+$/.test(form.editionYear.trim()) || year < 1900 || year > 3000) errors.editionYear = "invalid";
  if (!form.licenseCode.trim()) errors.licenseCode = "required";
  else if (form.licenseCode.trim().length > 80) errors.licenseCode = "tooLong";
  if (form.description.trim().length > 4000) errors.description = "tooLong";
  if (form.attribution.trim().length > 4000) errors.attribution = "tooLong";
  if (form.levels.some((row) => !wholeNumber(row.proficiencyBonus, 1) || (row.experienceThreshold.trim() !== "" && !wholeNumber(row.experienceThreshold, 0)))) {
    errors.levels = "invalid";
  }
  const cells = form.slots.flat().filter((cell) => cell.trim() !== "");
  if (cells.some((cell) => !wholeNumber(cell, 0))) errors.slots = "invalid";
  else if (cells.length === 0) errors.slots = "required";

  return errors;
}

/** The request: empty texts left out, empty slot cells left out. */
export function createRulesetBodyOf(form: RulesetForm): CreateRulesetBody {
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    editionYear: Number(form.editionYear),
    licenseCode: form.licenseCode.trim(),
    ...(form.description.trim() ? { description: form.description.trim() } : {}),
    ...(form.attribution.trim() ? { attribution: form.attribution.trim() } : {}),
    levelProgressions: form.levels.map((row, index) => ({
      characterLevel: index + 1,
      proficiencyBonus: Number(row.proficiencyBonus),
      experienceThreshold: row.experienceThreshold.trim() === "" ? null : Number(row.experienceThreshold),
    })),
    spellSlotProgressions: form.slots.flatMap((row, casterIndex) =>
      row.flatMap((cell, slotIndex) =>
        cell.trim() === "" ? [] : [{ casterLevel: casterIndex + 1, slotLevel: slotIndex + 1, slotCount: Number(cell) }],
      ),
    ),
  } as CreateRulesetBody;
}

/** What an existing ruleset changes: its texts and whether it is offered. */
export type RulesetDetailsForm = { name: string; description: string; attribution: string; status: OfficialRuleset["status"] };

export function rulesetDetailsOf(ruleset: OfficialRuleset): RulesetDetailsForm {
  return { name: ruleset.name, description: ruleset.description ?? "", attribution: ruleset.attribution ?? "", status: ruleset.status };
}

export function checkRulesetDetails(form: RulesetDetailsForm): RulesetErrors {
  const errors: RulesetErrors = {};

  if (!form.name.trim()) errors.name = "required";
  else if (form.name.trim().length > 120) errors.name = "tooLong";
  if (form.description.trim().length > 4000) errors.description = "tooLong";
  if (form.attribution.trim().length > 4000) errors.attribution = "tooLong";
  return errors;
}

/** Only the changed fields with the version they were read in; null when nothing changed. */
export function rulesetChangesOf(form: RulesetDetailsForm, stored: RulesetDetailsForm, version: number): UpdateRulesetBody | null {
  const text = (value: string) => value.trim() || null;
  const body: Record<string, unknown> = {};

  if (form.name.trim() !== stored.name) body.name = form.name.trim();
  if (text(form.description) !== text(stored.description)) body.description = text(form.description);
  if (text(form.attribution) !== text(stored.attribution)) body.attribution = text(form.attribution);
  if (form.status !== stored.status) body.status = form.status;
  return Object.keys(body).length > 0 ? ({ ...body, expectedVersion: version } as UpdateRulesetBody) : null;
}

import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { createSpell, type CreateSpellBody, type FullSpell, updateSpell, type UpdateSpellBody } from "./api";
import { editableSpellQuery } from "./queries";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TRIGGER_MAX = 500;
const DETAIL_MAX = 500;
const LABEL_MAX = 160;
const TEXT_MAX = 50_000;
const SECTION_MAX = 20_000;
const ROWS_MAX = 10;
const PART_MAX = 50;

type Full = FullSpell;
type Material = Full["materials"][number];
type Requirement = Full["requirements"][number];
type Target = Full["targets"][number];
type Area = NonNullable<Target["area"]>;

// Value lists of the editor, in the order they are offered; labels in `spells.<list>.<CODE>`.
export const CASTING_TIME_TYPES = ["ACTION", "BONUS_ACTION", "REACTION", "MINUTE", "HOUR"] as const satisfies readonly Full["castingTimeType"][];
export const RANGE_TYPES = ["SELF", "TOUCH", "DISTANCE", "SIGHT", "UNLIMITED"] as const satisfies readonly Full["rangeType"][];
export const RANGE_UNITS = ["FEET", "METERS", "MILES", "KILOMETERS"] as const satisfies readonly NonNullable<Full["rangeUnit"]>[];
export const DURATION_TYPES = ["INSTANTANEOUS", "TIMED", "UNTIL_DISPELLED", "SPECIAL"] as const satisfies readonly Full["durationType"][];
export const DURATION_UNITS = ["ROUND", "MINUTE", "HOUR", "DAY"] as const satisfies readonly NonNullable<Full["durationUnit"]>[];
export const REQUIREMENT_TYPES = ["FOCUS", "FREE_HAND", "SPECIAL"] as const satisfies readonly Requirement["type"][];
export const TARGET_TYPES = ["SELF", "CREATURE", "OBJECT", "POINT", "AREA"] as const satisfies readonly Target["targetType"][];
export const AREA_SHAPES = ["CONE", "CUBE", "CYLINDER", "EMANATION", "LINE", "SPHERE"] as const satisfies readonly Area["shape"][];
export const AREA_UNITS = ["FEET", "METERS"] as const satisfies readonly Area["unit"][];
export const CURRENCIES = ["CP", "SP", "EP", "GP", "PP"] as const satisfies readonly NonNullable<Material["currency"]>[];

/** A material component as typed: numbers as text. */
export type MaterialRow = {
  description: string;
  costAmount: string;
  currency: NonNullable<Material["currency"]>;
  consumed: boolean;
  replaceableByFocus: boolean;
};
type RequirementRow = { type: Requirement["type"]; details: string };
/** A target as typed; `key` stays as stored, effects name it. */
export type TargetRow = {
  key: string;
  targetType: Target["targetType"];
  minimumCount: string;
  maximumCount: string;
  hasArea: boolean;
  shape: Area["shape"];
  size: string;
  unit: Area["unit"];
  height: string;
  width: string;
  description: string;
};
export type SectionRow = { key: string; title: string; content: string };

/**
 * The editor's form: everything but effects, choices and scaling, which keep their stored value
 * (they are not sent while unchanged). Numbers as typed text; what is sent is derived from it
 * (`valuesOf`), so fields that no longer apply (a trigger of a spell that is no reaction any more,
 * the distance of a range that is none) are emptied as the API asks.
 */
export type SpellForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  level: string;
  school: Full["school"];
  isRitual: boolean;
  castingTimeType: Full["castingTimeType"];
  castingTimeAmount: string;
  castingTrigger: string;
  rangeType: Full["rangeType"];
  rangeDistance: string;
  rangeUnit: NonNullable<Full["rangeUnit"]>;
  durationType: Full["durationType"];
  durationAmount: string;
  durationUnit: NonNullable<Full["durationUnit"]>;
  requiresConcentration: boolean;
  componentVerbal: boolean;
  componentSomatic: boolean;
  componentMaterial: boolean;
  materials: MaterialRow[];
  requirements: RequirementRow[];
  targets: TargetRow[];
  spellListIds: string[];
  description: string;
  higherLevelDescription: string;
  sections: SectionRow[];
};

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export function numberOf(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  return trimmed === "" ? null : Number(trimmed);
}

/** A key not used by `rows` yet (`<prefix>_<n>`), for new targets and sections. */
function freeKey(prefix: string, rows: readonly { key: string }[]): string {
  const used = new Set(rows.map((row) => row.key));
  let index = rows.length + 1;
  while (used.has(`${prefix}_${index}`)) index += 1;
  return `${prefix}_${index}`;
}

export const blankMaterial = (): MaterialRow => ({ description: "", costAmount: "", currency: "GP", consumed: false, replaceableByFocus: true });
export const blankTarget = (rows: readonly TargetRow[]): TargetRow => ({
  key: freeKey("target", rows),
  targetType: "CREATURE",
  minimumCount: "",
  maximumCount: "",
  hasArea: false,
  shape: "SPHERE",
  size: "",
  unit: "FEET",
  height: "",
  width: "",
  description: "",
});
export const blankSection = (rows: readonly SectionRow[]): SectionRow => ({ key: freeKey("section", rows), title: "", content: "" });

function formOf(spell: Full): SpellForm {
  return {
    name: spell.name,
    summary: spell.summary ?? "",
    status: spell.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: spell.releasedToPlayers,
    level: String(spell.level),
    school: spell.school,
    isRitual: spell.isRitual,
    castingTimeType: spell.castingTimeType,
    castingTimeAmount: String(spell.castingTimeAmount),
    castingTrigger: spell.castingTrigger ?? "",
    rangeType: spell.rangeType,
    rangeDistance: text(spell.rangeDistance),
    rangeUnit: spell.rangeUnit ?? "FEET",
    durationType: spell.durationType,
    durationAmount: text(spell.durationAmount),
    durationUnit: spell.durationUnit ?? "MINUTE",
    requiresConcentration: spell.requiresConcentration,
    componentVerbal: spell.componentVerbal,
    componentSomatic: spell.componentSomatic,
    componentMaterial: spell.componentMaterial,
    materials: spell.materials.map((material) => ({
      description: material.description,
      costAmount: text(material.costAmount),
      currency: material.currency ?? "GP",
      consumed: material.consumed,
      replaceableByFocus: material.replaceableByFocus,
    })),
    requirements: spell.requirements.map((requirement) => ({ type: requirement.type, details: requirement.details ?? "" })),
    targets: spell.targets.map((target) => ({
      key: target.key,
      targetType: target.targetType,
      minimumCount: text(target.minimumCount),
      maximumCount: text(target.maximumCount),
      hasArea: target.area !== null,
      shape: target.area?.shape ?? "SPHERE",
      size: text(target.area?.size),
      unit: target.area?.unit ?? "FEET",
      height: text(target.area?.height),
      width: text(target.area?.width),
      description: target.description ?? "",
    })),
    spellListIds: [...spell.spellListIds],
    description: spell.description ?? "",
    higherLevelDescription: spell.higherLevelDescription ?? "",
    sections: [...spell.sections]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((section) => ({ key: section.key, title: section.title, content: section.content })),
  };
}

export function blankForm(): SpellForm {
  return {
    name: "",
    summary: "",
    status: "ACTIVE",
    releasedToPlayers: false,
    level: "1",
    school: "EVOCATION",
    isRitual: false,
    castingTimeType: "ACTION",
    castingTimeAmount: "1",
    castingTrigger: "",
    rangeType: "DISTANCE",
    rangeDistance: "",
    rangeUnit: "FEET",
    durationType: "INSTANTANEOUS",
    durationAmount: "",
    durationUnit: "MINUTE",
    requiresConcentration: false,
    componentVerbal: true,
    componentSomatic: true,
    componentMaterial: false,
    materials: [],
    requirements: [],
    targets: [],
    spellListIds: [],
    description: "",
    higherLevelDescription: "",
    sections: [],
  };
}

/** Casting times with an amount (the others take exactly one). */
export const timedCastingOf = (form: SpellForm) => form.castingTimeType === "MINUTE" || form.castingTimeType === "HOUR";
/** Target types counted one by one, and those that may have an area. */
export const COUNTED_TARGETS = new Set<Target["targetType"]>(["CREATURE", "OBJECT", "POINT", "AREA"]);
export const AREA_TARGETS = new Set<Target["targetType"]>(["SELF", "POINT", "AREA"]);

function areaOf(row: TargetRow): Area | null {
  if (row.targetType !== "AREA" && !(AREA_TARGETS.has(row.targetType) && row.hasArea)) return null;
  return {
    shape: row.shape,
    size: numberOf(row.size) ?? 0,
    unit: row.unit,
    height: row.shape === "CYLINDER" ? (numberOf(row.height) ?? 0) : null,
    width: row.shape === "LINE" ? (numberOf(row.width) ?? 0) : null,
  };
}

/** What the form stands for, as the API's fields: what no longer applies is emptied. */
function valuesOf(form: SpellForm) {
  const level = numberOf(form.level) ?? 0;
  const timed = form.durationType === "TIMED";
  const distance = form.rangeType === "DISTANCE";
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    level,
    school: form.school,
    isRitual: level > 0 && form.isRitual,
    castingTimeType: form.castingTimeType,
    castingTimeAmount: timedCastingOf(form) ? (numberOf(form.castingTimeAmount) ?? 1) : 1,
    castingTrigger: form.castingTimeType === "REACTION" ? form.castingTrigger.trim() || null : null,
    rangeType: form.rangeType,
    rangeDistance: distance ? numberOf(form.rangeDistance) : null,
    rangeUnit: distance ? form.rangeUnit : null,
    durationType: form.durationType,
    durationAmount: timed ? numberOf(form.durationAmount) : null,
    durationUnit: timed ? form.durationUnit : null,
    requiresConcentration: form.durationType !== "INSTANTANEOUS" && form.requiresConcentration,
    componentVerbal: form.componentVerbal,
    componentSomatic: form.componentSomatic,
    componentMaterial: form.componentMaterial,
    materials: form.componentMaterial
      ? form.materials.map((row) => {
          const cost = numberOf(row.costAmount);
          return {
            description: row.description.trim(),
            costAmount: cost,
            currency: cost === null ? null : row.currency,
            consumed: cost !== null && row.consumed,
            replaceableByFocus: cost === null && row.replaceableByFocus,
          };
        })
      : [],
    requirements: form.requirements.map((row) => ({ type: row.type, details: row.details.trim() || null })),
    targets: form.targets.map((row) => ({
      key: row.key,
      targetType: row.targetType,
      minimumCount: COUNTED_TARGETS.has(row.targetType) ? numberOf(row.minimumCount) : null,
      maximumCount: COUNTED_TARGETS.has(row.targetType) ? numberOf(row.maximumCount) : null,
      area: areaOf(row),
      description: row.description.trim() || null,
    })),
    spellListIds: [...form.spellListIds],
    description: form.description.trim() || null,
    higherLevelDescription: form.higherLevelDescription.trim() || null,
    sections: form.sections.map((row, index) => ({ key: row.key, title: row.title.trim(), content: row.content, displayOrder: index })),
  };
}
type Values = ReturnType<typeof valuesOf>;

/** The keys of the form whose errors the editor shows, and the section each one is in. */
export const FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  level: "basics",
  castingTimeAmount: "casting",
  castingTrigger: "casting",
  rangeDistance: "casting",
  durationAmount: "casting",
  componentMaterial: "components",
  materials: "components",
  requirements: "components",
  targets: "targets",
  spellListIds: "lists",
  description: "text",
  higherLevelDescription: "text",
  sections: "text",
} as const;
export type SpellErrorField = keyof typeof FIELD_SECTIONS;
export type SpellErrors = Record<SpellErrorField, string>;
export type SpellSection = (typeof FIELD_SECTIONS)[SpellErrorField] | "picture" | "links";
const FIELDS = Object.keys(FIELD_SECTIONS) as SpellErrorField[];
/** The parts whose rows carry their own errors (`partErrors`, by path such as `materials.0.costAmount`). */
const PART_FIELDS = ["materials", "requirements", "targets", "sections"] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request, without empty values. */
export function createBodyOf(form: SpellForm): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: SpellForm, base: SpellForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

/** Message keys of the checks (`spells.editor.errors.<key>`) with their parameters. */
type Issue = { key: string; params?: Record<string, number> };

/**
 * The API's rules, as issues by path: the form's fields (`name`, `rangeDistance` …) and the rows'
 * fields (`materials.0.costAmount`). `effects` are the stored effects (they name target keys).
 */
export function checkSpell(form: SpellForm, effects: readonly { targetKey: string | null }[] = []): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const values = valuesOf(form);
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const required: Issue = { key: "required" };
  const whole = (value: number | null, min: number, max: number): Issue | null =>
    value !== null && (!Number.isInteger(value) || value < min || value > max) ? { key: "range", params: { min, max } } : null;
  const positive = (value: number | null, max: number): Issue | null =>
    value === null ? required : Number.isNaN(value) || value <= 0 || value > max ? { key: "positive" } : null;
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);

  set("name", !values.name ? { key: "nameRequired" } : tooLong(values.name, NAME_MAX));
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  set("level", whole(numberOf(form.level), 0, 9) ?? (form.level.trim() ? null : required));
  if (timedCastingOf(form)) set("castingTimeAmount", whole(numberOf(form.castingTimeAmount), 1, 1000) ?? (form.castingTimeAmount.trim() ? null : required));
  if (form.castingTimeType === "REACTION") set("castingTrigger", values.castingTrigger ? tooLong(values.castingTrigger, TRIGGER_MAX) : required);
  if (form.rangeType === "DISTANCE") set("rangeDistance", values.rangeDistance === null ? required : whole(values.rangeDistance, 1, 1_000_000));
  if (form.durationType === "TIMED") set("durationAmount", values.durationAmount === null ? required : whole(values.durationAmount, 1, 1000));
  if (form.componentMaterial && form.materials.length === 0) set("componentMaterial", { key: "materialNeeded" });
  if (form.materials.length > ROWS_MAX) set("materials", { key: "rowsMax", params: { max: ROWS_MAX } });

  form.materials.forEach((row, index) => {
    if (!form.componentMaterial) return;
    const path = `materials.${index}`;
    set(`${path}.description`, row.description.trim() ? tooLong(row.description.trim(), DETAIL_MAX) : required);
    const cost = numberOf(row.costAmount);
    if (cost !== null) set(`${path}.costAmount`, Number.isNaN(cost) || cost <= 0 || cost > 10_000_000 ? { key: "positive" } : null);
  });

  const types = new Set<string>();
  form.requirements.forEach((row, index) => {
    const path = `requirements.${index}`;
    if (types.has(row.type)) set(`${path}.type`, { key: "duplicate" });
    types.add(row.type);
    set(`${path}.details`, row.type === "SPECIAL" && !row.details.trim() ? required : tooLong(row.details.trim(), DETAIL_MAX));
  });

  if (form.targets.length > PART_MAX) set("targets", { key: "rowsMax", params: { max: PART_MAX } });
  form.targets.forEach((row, index) => {
    const path = `targets.${index}`;
    const min = COUNTED_TARGETS.has(row.targetType) ? numberOf(row.minimumCount) : null;
    const max = COUNTED_TARGETS.has(row.targetType) ? numberOf(row.maximumCount) : null;
    set(`${path}.minimumCount`, whole(min, 1, 100));
    set(`${path}.maximumCount`, whole(max, 1, 100));
    if (min !== null && max !== null && min > max) set(`${path}.minimumCount`, { key: "minAboveMax" });
    if (areaOf(row)) {
      set(`${path}.size`, positive(numberOf(row.size), 100_000));
      if (row.shape === "CYLINDER") set(`${path}.height`, positive(numberOf(row.height), 100_000));
      if (row.shape === "LINE") set(`${path}.width`, positive(numberOf(row.width), 100_000));
    }
    set(`${path}.description`, tooLong(row.description.trim(), DETAIL_MAX));
  });
  // Stored effects name targets by key; such a target may change but not disappear.
  const keys = new Set(form.targets.map((row) => row.key));
  if (effects.some((effect) => effect.targetKey !== null && !keys.has(effect.targetKey))) set("targets", { key: "targetInUse" });

  set("description", tooLong(values.description, TEXT_MAX));
  set("higherLevelDescription", tooLong(values.higherLevelDescription, TEXT_MAX));
  if (form.sections.length > PART_MAX) set("sections", { key: "rowsMax", params: { max: PART_MAX } });
  form.sections.forEach((row, index) => {
    const path = `sections.${index}`;
    set(`${path}.title`, row.title.trim() ? tooLong(row.title.trim(), LABEL_MAX) : required);
    set(`${path}.content`, tooLong(row.content, SECTION_MAX));
  });
  if (!values.description && values.sections.length === 0 && effects.length === 0) set("description", { key: "textNeeded" });
  return issues;
}

/**
 * The editing of one spell in the game master's drawer: the form, the checks before sending (the
 * same rules the API checks, with texts at the field) and saving (create, or only the changed
 * fields with both versions). Built on `useVersionedForm`, like the item editor.
 */
export function useSpellEditing(options: {
  campaignId: Ref<string | null>;
  /** The spell being edited; null for a new one (or while it loads). */
  spell: Ref<Full | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createSpell>) => createSpell(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateSpell>) => updateSpell(...args) });

  const editing = useVersionedForm<SpellForm>({
    stored: () => (options.spell.value ? formOf(options.spell.value) : null),
    blank: blankForm,
    key: options.key,
    same,
  });
  const form = editing.form as SpellForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as SpellErrors);
  /** Errors at the fields of the rows, by path (`materials.0.costAmount`). */
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  // A marked field stops being marked once it is changed; the next save checks everything again.
  for (const field of FIELDS) {
    watch(
      () => form[field as keyof SpellForm],
      () => {
        errors[field] = "";
        if ((PART_FIELDS as readonly string[]).includes(field)) clearPartErrors(`${field}.`);
      },
      { deep: true },
    );
  }
  watch(
    () => [form.componentMaterial, form.materials.length, form.sections.length],
    () => {
      errors.componentMaterial = "";
      errors.description = "";
    },
  );

  function clearErrors(): void {
    for (const field of FIELDS) errors[field] = "";
    clearPartErrors();
  }

  function reset(): void {
    editing.discard();
    clearErrors();
  }

  /** Returns whether the form may be sent; marks the fields otherwise. */
  function check(): boolean {
    clearErrors();
    for (const [path, issue] of checkSpell(form, options.spell.value?.effects ?? [])) {
      // i18n-dynamic: spells.editor.errors.*
      const message = t(`spells.editor.errors.${issue.key}` as never, issue.params ?? {});
      const [field, ...rest] = path.split(".");
      if (rest.length) {
        partErrors[path] = message;
        if (!errors[field as SpellErrorField]) errors[field as SpellErrorField] = t("spells.editor.errors.rows");
      } else if (!errors[field as SpellErrorField]) errors[field as SpellErrorField] = message;
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names (a rule the form doesn't know yet), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    if (error.status === 409 && (error.details as { reason?: unknown } | null | undefined)?.reason === "codeTaken") {
      errors.name = t("spells.editor.errors.codeTaken");
      return t("spells.editor.errors.codeTaken");
    }
    if (error.status === 400 && Array.isArray(error.details)) {
      for (const issue of error.details as Array<{ instancePath?: unknown; path?: unknown }>) {
        const path =
          typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
        const first = path[0];
        if (typeof first === "string" && first in FIELD_SECTIONS && !errors[first as SpellErrorField]) {
          errors[first as SpellErrorField] = t("spells.editor.errors.rule");
        }
        if (path.length > 1 && (PART_FIELDS as readonly string[]).includes(first ?? "")) partErrors[path.join(".")] = t("spells.editor.errors.rule");
      }
      return t("spells.editor.errors.refused");
    }
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored spell, or null when nothing was sent or the API refused it. */
  async function save(): Promise<Full | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.spell.value;
    let changes: Partial<Values> = {};
    if (current) {
      changes = changesOf(form, editing.base());
      if (Object.keys(changes).length === 0) {
        editing.saved.value = true;
        editing.conflict.value = false;
        editing.conflictFields.value = [];
        return current;
      }
    }

    const stored = await editing.submit(
      async () => {
        if (current) {
          return (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateSpellBody,
          ])) as unknown as Full;
        }
        return (await createMutation.mutateAsync([campaignId, createBodyOf(form) as unknown as CreateSpellBody])) as Full;
      },
      {
        messageOf,
        reload: () =>
          current ? queryClient.invalidateQueries({ queryKey: editableSpellQuery(campaignId, current.id).queryKey }) : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableSpellQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "spells") });
    return stored;
  }

  return {
    form,
    errors,
    partErrors,
    failure: editing.failure,
    conflict: editing.conflict,
    asked: editing.asked,
    keep: editing.keep,
    busy: editing.busy,
    dirty: editing.dirty,
    unsaved: editing.unsaved,
    reset,
    save,
  };
}

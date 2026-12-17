import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { type ForbiddenRule, forbiddenRuleOf } from "@/core/content/forbidden";
import { campaignKey } from "@/core/api/queryClient";
import { MOVEMENT_MODES } from "@/core/rules/vocabulary";
import { freeKey, numberOf } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { blankGrant, checkGrant, grantOf, grantRowOf, type GrantRow, plainBindingOf } from "@/modules/features/grants";
import { rulesetIdsOf, rulesetValuesOf, useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { createSpecies, type CreateSpeciesBody, type FullSpecies, updateSpecies, type UpdateSpeciesBody } from "./api";
import { SPECIES_SIZES } from "./format";
import { editableSpeciesQuery } from "./queries";
import { useSpeciesI18n } from "./i18n";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TEXT_MAX = 50_000;
const SECTION_MAX = 20_000;
const NOTES_MAX = 2_000;
const FORMULA_MAX = 100;
const PART_MAX = 50;
const GROUPS_MAX = 10;
const AGE_MAX = 100_000;
const SPEED_MAX = 1_000;
const LEVEL_MAX = 20;

type Size = (typeof SPECIES_SIZES)[number];
type Grant = FullSpecies["featureGrants"][number];
export const LIFESPAN_MODES = ["RULESET_DEFAULT", "SPECIES_SPECIFIC", "UNSPECIFIED"] as const satisfies readonly FullSpecies["lifespanMode"][];
/** Ways to move besides walking, which every species has as its base speed. */
export const OTHER_MOVEMENT_MODES = MOVEMENT_MODES.filter((mode) => mode !== "WALK");

/** A way to move besides walking: its own distance, or (null) equal to the walking speed. */
export type MovementRow = { mode: (typeof OTHER_MOVEMENT_MODES)[number]; likeWalking: boolean; distance: string };
/** A group of variants a character picks from; the code is what variants name. */
export type GroupRow = { key: string; name: string; required: boolean; minimum: string; maximum: string };
export type SpeciesGrantRow = GrantRow & { level: string };
export type SectionRow = { key: string; title: string; content: string };

/**
 * The editor's form, numbers as typed text. What is sent is derived from it (`valuesOf`), so a
 * profile without values is sent as none and an optional group as a minimum of zero.
 */
export type SpeciesForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  /** Rulesets the content is for (only chosen in the library; none: every ruleset). */
  rulesetIds: string[];
  creatureType: FullSpecies["creatureType"];
  sizes: Size[];
  defaultSize: Size | "";
  walk: string;
  movements: MovementRow[];
  lifespanMode: FullSpecies["lifespanMode"];
  adulthoodAge: string;
  typicalLifespan: string;
  maximumLifespan: string;
  ageNotes: string;
  heightFormula: string;
  weightFormula: string;
  physicalNotes: string;
  variantGroups: GroupRow[];
  featureGrants: SpeciesGrantRow[];
  textSections: SectionRow[];
  description: string;
};

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);

function formOf(species: FullSpecies): SpeciesForm {
  const offered = new Set(species.sizeOptions.map((option) => option.size));
  const walk = species.movementModes.find((mode) => mode.isBase) ?? species.movementModes.find((mode) => mode.mode === "WALK");
  return {
    name: species.name,
    summary: species.summary ?? "",
    status: species.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: species.releasedToPlayers,
    rulesetIds: rulesetIdsOf(species),
    creatureType: species.creatureType,
    sizes: SPECIES_SIZES.filter((size) => offered.has(size)),
    defaultSize: species.sizeOptions.find((option) => option.isDefault)?.size ?? "",
    walk: text(walk?.distanceFeet),
    movements: OTHER_MOVEMENT_MODES.flatMap((mode) => {
      const stored = species.movementModes.find((movement) => movement.mode === mode && !movement.isBase);
      return stored ? [{ mode, likeWalking: stored.distanceFeet === null, distance: text(stored.distanceFeet) }] : [];
    }),
    lifespanMode: species.lifespanMode,
    adulthoodAge: text(species.ageProfile?.adulthoodAge),
    typicalLifespan: text(species.ageProfile?.typicalLifespan),
    maximumLifespan: text(species.ageProfile?.maximumLifespan),
    ageNotes: species.ageProfile?.notes ?? "",
    heightFormula: species.physicalProfile?.heightFormula ?? "",
    weightFormula: species.physicalProfile?.weightFormula ?? "",
    physicalNotes: species.physicalProfile?.notes ?? "",
    variantGroups: byOrder(species.variantGroups).map((group) => ({
      key: group.code,
      name: group.name,
      required: group.required,
      minimum: String(group.minimumSelections),
      maximum: String(group.maximumSelections),
    })),
    featureGrants: byOrder(species.featureGrants).map((grant) => ({ ...grantRowOf(grant), level: String(grant.minimumCharacterLevel) })),
    textSections: byOrder(species.textSections).map((section) => ({ key: section.key, title: section.title, content: section.content })),
    description: species.description ?? "",
  };
}

/** A new species: medium, walking 30 feet, a humanoid with the ruleset's lifespan. */
export function blankForm(): SpeciesForm {
  return {
    name: "",
    summary: "",
    status: "ACTIVE",
    releasedToPlayers: false,
    rulesetIds: [],
    creatureType: "HUMANOID",
    sizes: ["MEDIUM"],
    defaultSize: "MEDIUM",
    walk: "30",
    movements: [],
    lifespanMode: "RULESET_DEFAULT",
    adulthoodAge: "",
    typicalLifespan: "",
    maximumLifespan: "",
    ageNotes: "",
    heightFormula: "",
    weightFormula: "",
    physicalNotes: "",
    variantGroups: [],
    featureGrants: [],
    textSections: [],
    description: "",
  };
}

/** Grant keys are unique across the species and all its variants: pass every one of them. */
export const blankSpeciesGrant = (keys: readonly { key: string }[]): SpeciesGrantRow => ({ ...blankGrant(keys), level: "1" });
export const blankGroup = (rows: readonly GroupRow[]): GroupRow => ({ key: freeKey("group", rows), name: "", required: true, minimum: "1", maximum: "1" });
export const blankSection = (rows: readonly SectionRow[]): SectionRow => ({ key: freeKey("section", rows), title: "", content: "" });

const orNull = (value: string) => value.trim() || null;
const lifespanSet = (mode: SpeciesForm["lifespanMode"]) => mode === "SPECIES_SPECIFIC";

/** What the form stands for, as the API's fields: what no longer applies is emptied. */
function valuesOf(form: SpeciesForm) {
  const lifespans = lifespanSet(form.lifespanMode);
  const age = {
    adulthoodAge: numberOf(form.adulthoodAge),
    typicalLifespan: lifespans ? numberOf(form.typicalLifespan) : null,
    maximumLifespan: lifespans ? numberOf(form.maximumLifespan) : null,
    notes: orNull(form.ageNotes),
  };
  const physical = { heightFormula: orNull(form.heightFormula), weightFormula: orNull(form.weightFormula), notes: orNull(form.physicalNotes) };
  const sizes = SPECIES_SIZES.filter((size) => form.sizes.includes(size));
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    ...rulesetValuesOf(form.rulesetIds),
    creatureType: form.creatureType,
    lifespanMode: form.lifespanMode,
    sizeOptions: sizes.map((size, displayOrder) => ({ size, isDefault: size === form.defaultSize || sizes.length === 1, displayOrder })),
    movementModes: [
      { mode: "WALK" as const, distanceFeet: numberOf(form.walk), isBase: true },
      ...form.movements.map((row) => ({ mode: row.mode, distanceFeet: row.likeWalking ? null : numberOf(row.distance), isBase: false })),
    ],
    ageProfile: Object.values(age).some((value) => value !== null) ? age : null,
    physicalProfile: Object.values(physical).some((value) => value !== null) ? physical : null,
    variantGroups: form.variantGroups.map((row, displayOrder) => ({
      code: row.key,
      name: row.name.trim(),
      required: row.required,
      minimumSelections: row.required ? (numberOf(row.minimum) ?? 0) : 0,
      maximumSelections: numberOf(row.maximum) ?? 0,
      displayOrder,
    })),
    featureGrants: form.featureGrants.map(
      (row, index): Grant => ({
        ...grantOf(row, index),
        minimumCharacterLevel: numberOf(row.level) ?? 1,
        bindings: row.bindings.map((binding) => plainBindingOf(binding) as Grant["bindings"][number]),
      }),
    ),
    textSections: form.textSections.map((row, displayOrder) => ({ key: row.key, title: row.title.trim(), content: row.content.trim(), displayOrder })),
    description: form.description.trim() || null,
  };
}
type Values = ReturnType<typeof valuesOf>;

/** The keys of the form whose errors the editor shows, and the section each one is in. */
export const FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  sizes: "values",
  walk: "values",
  movements: "values",
  lifespanMode: "age",
  adulthoodAge: "age",
  typicalLifespan: "age",
  maximumLifespan: "age",
  ageNotes: "age",
  heightFormula: "age",
  weightFormula: "age",
  physicalNotes: "age",
  variantGroups: "variants",
  featureGrants: "features",
  textSections: "sections",
  description: "text",
} as const;
export type SpeciesErrorField = keyof typeof FIELD_SECTIONS;
export type SpeciesErrors = Record<SpeciesErrorField, string>;
export type SpeciesSection = (typeof FIELD_SECTIONS)[SpeciesErrorField] | "picture" | "links" | "history";
const FIELDS = Object.keys(FIELD_SECTIONS) as SpeciesErrorField[];
/** The form's keys and the error fields they clear when they change. */
const CLEARS: Partial<Record<keyof SpeciesForm, SpeciesErrorField[]>> = {
  name: ["name"],
  summary: ["summary"],
  sizes: ["sizes"],
  defaultSize: ["sizes"],
  walk: ["walk"],
  movements: ["movements"],
  lifespanMode: ["lifespanMode", "typicalLifespan", "maximumLifespan"],
  adulthoodAge: ["adulthoodAge", "typicalLifespan"],
  typicalLifespan: ["typicalLifespan", "lifespanMode"],
  maximumLifespan: ["maximumLifespan", "typicalLifespan", "lifespanMode"],
  ageNotes: ["ageNotes"],
  heightFormula: ["heightFormula"],
  weightFormula: ["weightFormula"],
  physicalNotes: ["physicalNotes"],
  variantGroups: ["variantGroups"],
  featureGrants: ["featureGrants"],
  textSections: ["textSections"],
  description: ["description"],
};
/** The definition parts: the API checks them as one, so a changed one sends all of them. */
const DEFINITION = ["sizeOptions", "movementModes", "ageProfile", "physicalProfile", "textSections", "variantGroups", "featureGrants"] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request, without empty values. */
export function createBodyOf(form: SpeciesForm): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: SpeciesForm, base: SpeciesForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changed = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))) as Partial<Values>;
  if (DEFINITION.some((key) => key in changed)) for (const key of DEFINITION) (changed as Record<string, unknown>)[key] = next[key];
  return changed;
}

/**
 * What an API refusal names: a taken code (409 `codeTaken`), or the fields (and grant rows, as
 * `featureGrants.<index>.<field>`) its issues point to: a 400's schema issues, a 409's rules of
 * referenced features (ability increases from 2024, class levels), with the rule a forbidden
 * feature breaks by row (`forbidden`). Null for anything else.
 */
export function refusalOf(
  error: unknown,
): { codeTaken: true } | { fields: SpeciesErrorField[]; parts: string[]; forbidden: Record<string, ForbiddenRule>; variants: string[] } | null {
  if (!isApiError(error)) return null;
  const details = error.details as { reason?: unknown; issues?: unknown } | unknown[] | null | undefined;
  if (error.status === 409 && !Array.isArray(details) && details?.reason === "codeTaken") return { codeTaken: true };
  const issues = Array.isArray(details) ? details : !Array.isArray(details) && Array.isArray(details?.issues) ? details.issues : null;
  if ((error.status !== 400 && error.status !== 409) || !issues) return null;
  const fields: SpeciesErrorField[] = [];
  const parts: string[] = [];
  const forbidden: Record<string, ForbiddenRule> = {};
  const variants: string[] = [];
  for (const issue of issues as Array<{ instancePath?: unknown; path?: unknown; code?: unknown }>) {
    const path = typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
    // A variant the change no longer fits (a feature it upgrades gone or granted later): `variants.<code>.…`.
    if (path[0] === "variants" && path[1] && !variants.includes(path[1])) variants.push(path[1]);
    const field = fieldOf(path.join("."));
    if (field && !fields.includes(field)) fields.push(field);
    if (field === "featureGrants" && path.length > 2) {
      const part = `featureGrants.${path[1]}.${path[2] === "minimumCharacterLevel" ? "level" : path[2]}`;
      parts.push(part);
      const rule = forbiddenRuleOf(issue.code);
      if (rule) forbidden[part] = rule;
    }
  }
  return { fields, parts, forbidden, variants };
}

// i18n-dynamic: species.editor.errors.forbidden.*
/** The text at a row the API refused: the rule a forbidden feature breaks, else in general. */
export const ruleText = (t: ReturnType<typeof useSpeciesI18n>["t"], rule: ForbiddenRule | undefined) =>
  rule ? t(`species.editor.errors.forbidden.${rule}` as never) : t("species.editor.errors.rule");

/** Message keys of the checks (`species.editor.errors.<key>`) with their parameters. */
export type Issue = { key: string; params?: Record<string, number> };

/** What the variants of the species hold that binds the editor: their groups and grant keys. */
export type VariantBinding = { variantGroupCode: string; featureGrants: readonly { key: string }[]; code?: string; name?: string };

/**
 * The API's rules, as issues by path: the form's fields (`name`, `walk` …) and the rows' fields
 * (`featureGrants.0.level`, `variantGroups.1.maximum`). `variants` are those of the stored species:
 * their grant keys are taken, their groups can't go.
 */
export function checkSpecies(form: SpeciesForm, variants: readonly VariantBinding[] = []): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const add = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const label = (value: string, max: number, required = true): Issue | null => {
    const trimmed = value.trim();
    if (!trimmed) return required ? { key: "required" } : null;
    return trimmed.length > max ? { key: "tooLong", params: { max } } : null;
  };
  const whole = (value: string, min: number, max: number, required = true): Issue | null => {
    const number = numberOf(value);
    if (number === null) return required ? { key: "required" } : null;
    if (!Number.isInteger(number)) return { key: "wholeNumber" };
    return number < min || number > max ? { key: "range", params: { min, max } } : null;
  };

  const name = form.name.trim();
  add("name", !name ? { key: "nameRequired" } : name.length > NAME_MAX ? { key: "tooLong", params: { max: NAME_MAX } } : null);
  add("summary", label(form.summary, SUMMARY_MAX, false));

  if (!form.sizes.length) add("sizes", { key: "sizeRequired" });
  else if (form.sizes.length > 1 && form.defaultSize && !form.sizes.includes(form.defaultSize)) add("sizes", { key: "defaultOffered" });

  add("walk", whole(form.walk, 1, SPEED_MAX));
  form.movements.forEach((row, index) => {
    if (!row.likeWalking) add(`movements.${index}.distance`, whole(row.distance, 0, SPEED_MAX));
  });

  add("adulthoodAge", whole(form.adulthoodAge, 0, AGE_MAX, false));
  if (lifespanSet(form.lifespanMode)) {
    add("typicalLifespan", whole(form.typicalLifespan, 0, AGE_MAX, false));
    add("maximumLifespan", whole(form.maximumLifespan, 0, AGE_MAX, false));
    if (!form.typicalLifespan.trim() && !form.maximumLifespan.trim()) add("lifespanMode", { key: "lifespanRequired" });
    const ordered = [form.adulthoodAge, form.typicalLifespan, form.maximumLifespan].map(numberOf).filter((value): value is number => value !== null && !Number.isNaN(value));
    if (ordered.some((value, index) => index > 0 && value < (ordered[index - 1] ?? 0))) add("typicalLifespan", { key: "ageOrder" });
  }
  add("ageNotes", label(form.ageNotes, NOTES_MAX, false));
  add("heightFormula", label(form.heightFormula, FORMULA_MAX, false));
  add("weightFormula", label(form.weightFormula, FORMULA_MAX, false));
  add("physicalNotes", label(form.physicalNotes, NOTES_MAX, false));

  if (form.variantGroups.length > GROUPS_MAX) add("variantGroups", { key: "rowsMax", params: { max: GROUPS_MAX } });
  const groups = new Set(form.variantGroups.map((row) => row.key));
  if (variants.some((variant) => !groups.has(variant.variantGroupCode))) add("variantGroups", { key: "groupInUse" });
  form.variantGroups.forEach((row, index) => {
    add(`variantGroups.${index}.name`, label(row.name, 160));
    const maximum = numberOf(row.maximum);
    add(`variantGroups.${index}.maximum`, whole(row.maximum, 1, 10));
    if (row.required) {
      add(`variantGroups.${index}.minimum`, whole(row.minimum, 1, 10));
      const minimum = numberOf(row.minimum);
      if (minimum !== null && maximum !== null && minimum > maximum) add(`variantGroups.${index}.minimum`, { key: "minimumAboveMaximum" });
    }
  });

  if (form.featureGrants.length > PART_MAX) add("featureGrants", { key: "rowsMax", params: { max: PART_MAX } });
  const variantKeys = new Set(variants.flatMap((variant) => variant.featureGrants.map((grant) => grant.key)));
  const keys = new Set<string>();
  form.featureGrants.forEach((row, index) => {
    const at = (field: string) => `featureGrants.${index}.${field}`;
    // A stored clash (written before the check, or a variant added meanwhile) shows at the row's feature: the key itself isn't shown.
    if (keys.has(row.key) || variantKeys.has(row.key)) add(at("featureAssetId"), { key: "grantKeyTaken" });
    keys.add(row.key);
    add(at("level"), whole(row.level, 1, LEVEL_MAX));
    checkGrant(row, at, add);
    // An upgrade or replacement changes a feature the species grants, at the same level or earlier.
    if (row.operation !== "GRANT" && row.targetFeatureAssetId && row.targetFeatureAssetId !== row.featureAssetId) {
      const targets = form.featureGrants.filter((other) => other !== row && other.featureAssetId === row.targetFeatureAssetId);
      const level = numberOf(row.level) ?? 1;
      if (!targets.length) add(at("targetFeatureAssetId"), { key: "targetNotGranted" });
      else if (targets.every((target) => (numberOf(target.level) ?? 1) > level)) add(at("level"), { key: "beforeTarget" });
    }
  });

  if (form.textSections.length > PART_MAX) add("textSections", { key: "rowsMax", params: { max: PART_MAX } });
  form.textSections.forEach((row, index) => {
    add(`textSections.${index}.title`, label(row.title, 160));
    add(`textSections.${index}.content`, label(row.content, SECTION_MAX));
  });
  add("description", label(form.description, TEXT_MAX, false));
  return issues;
}

/** The error field a path's issue is shown at (`sizeOptions` → `sizes`, `featureGrants.0.level` → `featureGrants`). */
function fieldOf(path: string): SpeciesErrorField | null {
  const first = path.split(".")[0] ?? "";
  if (first === "sizeOptions") return "sizes";
  if (first === "movementModes") return "movements";
  if (first === "ageProfile") return "typicalLifespan";
  if (first === "physicalProfile") return "heightFormula";
  return first in FIELD_SECTIONS ? (first as SpeciesErrorField) : null;
}

/**
 * The editing of one species in the game master's drawer: the form, the checks before sending
 * (the same rules the API checks, with texts at the field) and saving (create, or only the changed
 * fields with both versions). Built on `useVersionedForm`, like the background editor.
 */
export function useSpeciesEditing(options: {
  campaignId: Ref<string | null>;
  /** The species being edited; null for a new one (or while it loads). */
  species: Ref<FullSpecies | null>;
  /** The variants of the stored species. */
  variants: Ref<readonly VariantBinding[]>;
  key: () => unknown;
}) {
  const { t } = useSpeciesI18n();
  const queryClient = useQueryClient();
  const libraryRulesets = useLibraryRulesets();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createSpecies>) => createSpecies(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateSpecies>) => updateSpecies(...args) });

  const editing = useVersionedForm<SpeciesForm>({
    stored: () => (options.species.value ? formOf(options.species.value) : null),
    blank: () => ({ ...blankForm(), rulesetIds: libraryRulesets.defaults() }),
    key: options.key,
    same,
  });
  const form = editing.form as SpeciesForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as SpeciesErrors);
  /** Errors at the fields of the rows, by path (`featureGrants.0.level`). */
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  // A marked field stops being marked once it is changed; the next save checks everything again.
  for (const [key, fields] of Object.entries(CLEARS) as [keyof SpeciesForm, SpeciesErrorField[]][]) {
    watch(
      () => form[key],
      () => {
        for (const field of fields) {
          errors[field] = "";
          clearPartErrors(`${field}.`);
        }
      },
      { deep: true },
    );
  }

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
    for (const [path, issue] of checkSpecies(form, options.variants.value)) {
      // i18n-dynamic: species.editor.errors.*
      const message = t(`species.editor.errors.${issue.key}` as never, issue.params ?? {});
      const field = fieldOf(path);
      if (!field) continue;
      if (path.includes(".")) {
        partErrors[path] = message;
        if (!errors[field]) errors[field] = t("species.editor.errors.rows");
      } else if (!errors[field]) errors[field] = message;
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names (a rule the form doesn't know), else says it in general. */
  function messageOf(error: unknown): string {
    const refusal = refusalOf(error);
    if (!refusal) return t(errorMessageKey(error));
    if ("codeTaken" in refusal) {
      errors.name = t("species.editor.errors.codeTaken");
      return t("species.editor.errors.codeTaken");
    }
    for (const field of refusal.fields) if (!errors[field]) errors[field] = t("species.editor.errors.rule");
    for (const part of refusal.parts) partErrors[part] = ruleText(t, refusal.forbidden[part]);
    if (refusal.variants.length > 0) {
      // Variants upgrade or replace the species' features: said at the features, naming them.
      const names = refusal.variants.map((code) => options.variants.value.find((variant) => variant.code === code)?.name ?? code).join(", ");
      const message = t("species.editor.errors.variantsNoLongerFit", { names });
      if (!errors.featureGrants) errors.featureGrants = message;
      if (refusal.fields.length === 0) return message;
    }
    return t("species.editor.errors.refused");
  }

  /** Saves and returns the stored species, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullSpecies | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.species.value;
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
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateSpeciesBody,
          ])) as unknown as FullSpecies;
        }
        return (await createMutation.mutateAsync([campaignId, libraryRulesets.createBodyIn(createBodyOf(form)) as unknown as CreateSpeciesBody])) as unknown as FullSpecies;
      },
      {
        messageOf,
        reload: () =>
          current ? queryClient.invalidateQueries({ queryKey: editableSpeciesQuery(campaignId, current.id).queryKey }) : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableSpeciesQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "species") });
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

import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { freeKey, numberOf } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { bindingOf, checkGrant, grantOf, grantRowOf, type GrantRow } from "@/modules/features/grants";
import { rulesetIdsOf, rulesetValuesOf, useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { createFeat, type CreateFeatBody, type FeatCategory, type FullFeat, updateFeat, type UpdateFeatBody } from "./api";
import { checkPrerequisites, type GroupForm, groupOf, prerequisitesOf } from "./featPrerequisites";
import { editableFeatQuery } from "./queries";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const LABEL_MAX = 160;
const TEXT_MAX = 50_000;
const PART_MAX = 20;
const OPTIONS_MAX = 100;

type Choice = FullFeat["choices"][number];
type ChoiceType = Choice["choiceType"];
type AssetType = NonNullable<Choice["optionFilter"]>["assetTypes"][number];

export const REPEATABILITY_MODES = ["ONCE", "LIMITED", "UNLIMITED", "DISTINCT_BY_CHOICE"] as const satisfies readonly FullFeat["repeatability"]["mode"][];
export const CHECK_MODES = ["ON_ACQUISITION", "CONTINUOUS"] as const satisfies readonly FullFeat["prerequisiteCheckMode"][];
export const CHOICE_TYPES = [
  "ABILITY_SCORE",
  "SAVING_THROW",
  "SKILL_PROFICIENCY",
  "TOOL_PROFICIENCY",
  "WEAPON_PROFICIENCY",
  "ARMOR_PROFICIENCY",
  "LANGUAGE",
  "DAMAGE_TYPE",
  "SPELL",
  "FEAT",
  "FEATURE_OPTION",
  "CUSTOM",
] as const satisfies readonly ChoiceType[];
/**
 * Content a choice of this type may offer, as linked options or from the catalog (as the API
 * allows it); none: options are named only (abilities, skills, languages …).
 */
export const CHOICE_ASSET_TYPES: Record<ChoiceType, readonly AssetType[]> = {
  ABILITY_SCORE: [],
  SAVING_THROW: [],
  SKILL_PROFICIENCY: [],
  TOOL_PROFICIENCY: ["ITEM"],
  WEAPON_PROFICIENCY: ["ITEM"],
  ARMOR_PROFICIENCY: [],
  LANGUAGE: [],
  DAMAGE_TYPE: [],
  SPELL: ["SPELL"],
  FEAT: ["FEAT"],
  FEATURE_OPTION: ["FEATURE"],
  CUSTOM: [],
};
/** Choices among the abilities: their options are the six abilities (codes `str` …). */
export const ABILITY_CHOICES = new Set<ChoiceType>(["ABILITY_SCORE", "SAVING_THROW"]);

/** `forAnswers`: the answers of the choice this one depends on that offer the option; none: always. */
export type OptionRow = { code: string; label: string; linkedAssetId: string | null; forAnswers: string[] };
export type ChoiceRow = {
  key: string;
  label: string;
  choiceType: ChoiceType;
  minimumSelections: string;
  maximumSelections: string;
  dependsOnChoiceKey: string;
  /** Abilities: the answers raise them by `increaseTotal` points in all, none above `increaseMaximum`. */
  raises: boolean;
  increaseTotal: string;
  increaseMaximum: string;
  /** Options from the catalog (of `CHOICE_ASSET_TYPES`) instead of a list. */
  fromCatalog: boolean;
  /** Narrowing of catalog options as stored; the editor keeps it. */
  criteria: NonNullable<Choice["optionFilter"]>["criteria"];
  options: OptionRow[];
};

/**
 * The editor's form, numbers as typed text. What is sent is derived from it (`valuesOf`), so
 * values that no longer apply (a maximum of a feat that isn't limited, the options of a choice
 * that now comes from the catalog) are emptied as the API asks.
 */
export type FeatForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  /** Rulesets the content is for (only chosen in the library; none: every ruleset). */
  rulesetIds: string[];
  category: FeatCategory;
  minimumCharacterLevel: string;
  prerequisiteCheckMode: FullFeat["prerequisiteCheckMode"];
  prerequisites: GroupForm;
  repeatabilityMode: FullFeat["repeatability"]["mode"];
  maximumOccurrences: string;
  repeatabilityChoiceKey: string;
  choices: ChoiceRow[];
  featureGrants: GrantRow[];
  description: string;
};

const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);

export const blankChoice = (rows: readonly ChoiceRow[]): ChoiceRow => ({
  key: freeKey("choice", rows),
  label: "",
  choiceType: "CUSTOM",
  minimumSelections: "1",
  maximumSelections: "1",
  dependsOnChoiceKey: "",
  raises: false,
  increaseTotal: "1",
  increaseMaximum: "20",
  fromCatalog: false,
  criteria: {},
  options: [],
});
/** The options of the choice that is answered before this one (none: it depends on no choice with own options). */
export function answersBefore(rows: readonly ChoiceRow[], row: ChoiceRow): OptionRow[] {
  const before = rows.find((entry) => entry.key === row.dependsOnChoiceKey);
  return before && !catalogChoice(before) ? before.options : [];
}
export const blankOption = (rows: readonly OptionRow[]): OptionRow => ({
  code: freeKey("option", rows.map((row) => ({ key: row.code }))),
  label: "",
  linkedAssetId: null,
  forAnswers: [],
});

function formOf(feat: FullFeat): FeatForm {
  return {
    name: feat.name,
    summary: feat.summary ?? "",
    status: feat.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: feat.releasedToPlayers,
    rulesetIds: rulesetIdsOf(feat),
    category: feat.category,
    minimumCharacterLevel: text(feat.minimumCharacterLevel),
    prerequisiteCheckMode: feat.prerequisiteCheckMode,
    prerequisites: groupOf(feat.prerequisites),
    repeatabilityMode: feat.repeatability.mode,
    maximumOccurrences: text(feat.repeatability.maximumOccurrences),
    repeatabilityChoiceKey: feat.repeatability.repeatabilityChoiceKey ?? "",
    choices: byOrder(feat.choices).map((choice) => ({
      key: choice.key,
      label: choice.label,
      choiceType: choice.choiceType,
      minimumSelections: String(choice.minimumSelections),
      maximumSelections: String(choice.maximumSelections),
      dependsOnChoiceKey: choice.dependsOnChoiceKey ?? "",
      raises: choice.abilityIncrease !== null,
      increaseTotal: String(choice.abilityIncrease?.total ?? 1),
      increaseMaximum: String(choice.abilityIncrease?.maximumScore ?? 20),
      fromCatalog: choice.optionFilter !== null,
      criteria: choice.optionFilter?.criteria ?? {},
      options: choice.options.map((option) => ({ ...option, forAnswers: [...option.forAnswers] })),
    })),
    featureGrants: byOrder(feat.featureGrants).map(grantRowOf),
    description: feat.description ?? "",
  };
}

/** A new feat is a general one: every ruleset has those. */
export function blankForm(): FeatForm {
  return {
    name: "",
    summary: "",
    status: "ACTIVE",
    releasedToPlayers: false,
    rulesetIds: [],
    category: "GENERAL",
    minimumCharacterLevel: "",
    prerequisiteCheckMode: "ON_ACQUISITION",
    prerequisites: { mode: "ALL", rows: [] },
    repeatabilityMode: "ONCE",
    maximumOccurrences: "2",
    repeatabilityChoiceKey: "",
    choices: [],
    featureGrants: [],
    description: "",
  };
}

/** Whether the choice's options come from the catalog (only types that offer content may). */
const catalogChoice = (row: ChoiceRow) => row.fromCatalog && CHOICE_ASSET_TYPES[row.choiceType].length > 0;

const raises = (row: ChoiceRow) => row.choiceType === "ABILITY_SCORE" && row.raises;

/** What the form stands for, as the API's fields: what no longer applies is emptied. */
function valuesOf(form: FeatForm) {
  const mode = form.repeatabilityMode;
  const choiceKeys = new Set(form.choices.map((row) => row.key));
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    ...rulesetValuesOf(form.rulesetIds),
    category: form.category,
    minimumCharacterLevel: numberOf(form.minimumCharacterLevel),
    prerequisiteCheckMode: form.prerequisiteCheckMode,
    prerequisites: prerequisitesOf(form.prerequisites),
    repeatability: {
      mode,
      maximumOccurrences: mode === "LIMITED" ? numberOf(form.maximumOccurrences) : null,
      repeatabilityChoiceKey: mode === "DISTINCT_BY_CHOICE" ? form.repeatabilityChoiceKey || null : null,
    },
    choices: form.choices.map((row, index): Choice => {
      const answers = new Set(answersBefore(form.choices, row).map((option) => option.code));
      const catalog = catalogChoice(row);
      const linkable = CHOICE_ASSET_TYPES[row.choiceType].length > 0;
      return {
        key: row.key,
        label: row.label.trim(),
        choiceType: row.choiceType,
        minimumSelections: numberOf(row.minimumSelections) ?? 0,
        maximumSelections: numberOf(row.maximumSelections) ?? 0,
        abilityIncrease: raises(row) ? { total: numberOf(row.increaseTotal) ?? 0, maximumScore: numberOf(row.increaseMaximum) ?? 0 } : null,
        dependsOnChoiceKey: row.dependsOnChoiceKey && choiceKeys.has(row.dependsOnChoiceKey) ? row.dependsOnChoiceKey : null,
        optionFilter: catalog ? { assetTypes: [...CHOICE_ASSET_TYPES[row.choiceType]], criteria: row.criteria } : null,
        displayOrder: index,
        options: catalog
          ? []
          : row.options.map((option) => ({ code: option.code, label: option.label.trim(), linkedAssetId: linkable ? option.linkedAssetId : null, forAnswers: option.forAnswers.filter((answer) => answers.has(answer)) })),
      };
    }),
    featureGrants: form.featureGrants.map((row, index) => ({
      ...grantOf(row, index),
      // A binding to a choice that is gone can't be sent; the check names it first.
      bindings: row.bindings.map(bindingOf),
    })),
    description: form.description.trim() || null,
  };
}
type Values = ReturnType<typeof valuesOf>;

/** The keys of the form whose errors the editor shows, and the section each one is in. */
export const FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  category: "basics",
  minimumCharacterLevel: "basics",
  maximumOccurrences: "basics",
  repeatabilityChoiceKey: "basics",
  prerequisites: "prerequisites",
  choices: "choices",
  featureGrants: "features",
  description: "text",
} as const;
export type FeatErrorField = keyof typeof FIELD_SECTIONS;
export type FeatErrors = Record<FeatErrorField, string>;
export type FeatSection = (typeof FIELD_SECTIONS)[FeatErrorField] | "picture" | "links" | "history";
const FIELDS = Object.keys(FIELD_SECTIONS) as FeatErrorField[];
/** The parts whose rows carry their own errors (`partErrors`, by path such as `choices.0.label`). */
const PART_FIELDS = ["prerequisites", "choices", "featureGrants"] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request, without empty values. */
function createBodyOf(form: FeatForm): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/**
 * The fields an update sends: those whose value differs from what the form started from. The
 * definition parts go together (the API checks them as one), so a changed one sends all four.
 */
export function changesOf(form: FeatForm, base: FeatForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changed = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))) as Partial<Values>;
  const definition = ["prerequisites", "repeatability", "choices", "featureGrants"] as const;
  if (definition.some((key) => key in changed)) for (const key of definition) (changed as Record<string, unknown>)[key] = next[key];
  return changed;
}

/** Message keys of the checks (`feats.editor.errors.<key>`) with their parameters. */
type Issue = { key: string; params?: Record<string, number> };

/** Choices whose dependencies lead back to them. */
function cyclicChoices(rows: readonly ChoiceRow[]): Set<string> {
  const next = new Map(rows.map((row) => [row.key, row.dependsOnChoiceKey]));
  const cyclic = new Set<string>();
  for (const row of rows) {
    const seen = new Set<string>();
    let key: string | undefined = row.key;
    while (key && !seen.has(key)) {
      seen.add(key);
      key = next.get(key) || undefined;
    }
    if (key === row.key) cyclic.add(row.key);
  }
  return cyclic;
}

/**
 * The API's rules, as issues by path: the form's fields (`name`, `maximumOccurrences` …) and the
 * rows' fields (`choices.0.label`, `featureGrants.1.featureAssetId`, `prerequisites.0.minimum`).
 */
export function checkFeat(form: FeatForm, featAssetId: string | null): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const values = valuesOf(form);
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const required: Issue = { key: "required" };
  const whole = (value: number | null, min: number, max: number): Issue | null =>
    value !== null && (!Number.isInteger(value) || value < min || value > max) ? { key: "range", params: { min, max } } : null;
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);

  set("name", !values.name ? { key: "nameRequired" } : tooLong(values.name, NAME_MAX));
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  set("minimumCharacterLevel", whole(values.minimumCharacterLevel, 1, 20));
  if (form.repeatabilityMode === "LIMITED") {
    set("maximumOccurrences", values.repeatability.maximumOccurrences === null ? required : whole(values.repeatability.maximumOccurrences, 2, 20));
  }
  if (form.repeatabilityMode === "DISTINCT_BY_CHOICE") {
    const choice = form.choices.find((row) => row.key === form.repeatabilityChoiceKey);
    set("repeatabilityChoiceKey", !choice ? required : (numberOf(choice.minimumSelections) ?? 0) < 1 ? { key: "repeatChoiceOptional" } : null);
  }
  for (const [path, issue] of checkPrerequisites(form.prerequisites, featAssetId)) set(path, issue);

  if (form.choices.length > PART_MAX) set("choices", { key: "rowsMax", params: { max: PART_MAX } });
  const cyclic = cyclicChoices(form.choices);
  const choiceKeys = new Set<string>();
  form.choices.forEach((row, index) => {
    const path = `choices.${index}`;
    if (choiceKeys.has(row.key)) set(`${path}.label`, { key: "duplicate" });
    choiceKeys.add(row.key);
    set(`${path}.label`, row.label.trim() ? tooLong(row.label.trim(), LABEL_MAX) : required);
    const min = numberOf(row.minimumSelections);
    const max = numberOf(row.maximumSelections);
    set(`${path}.minimumSelections`, min === null ? required : whole(min, 0, 20));
    set(`${path}.maximumSelections`, max === null ? required : whole(max, 1, 20));
    if (min !== null && max !== null && min > max) set(`${path}.minimumSelections`, { key: "minAboveMax" });
    if (raises(row)) {
      const total = numberOf(row.increaseTotal);
      set(`${path}.increaseTotal`, total === null ? required : whole(total, 1, 10));
      if (total !== null && max !== null && max > total) set(`${path}.increaseTotal`, { key: "increaseTooSmall" });
      set(`${path}.increaseMaximum`, numberOf(row.increaseMaximum) === null ? required : whole(numberOf(row.increaseMaximum), 1, 30));
    }
    if (row.dependsOnChoiceKey && cyclic.has(row.key)) set(`${path}.dependsOnChoiceKey`, { key: "cycle" });
    if (catalogChoice(row)) return;
    if (row.options.length === 0) set(`${path}.options`, { key: "optionsNeeded" });
    else if (min !== null && row.options.length < min) set(`${path}.options`, { key: "optionsTooFew", params: { min } });
    if (row.options.length > OPTIONS_MAX) set(`${path}.options`, { key: "rowsMax", params: { max: OPTIONS_MAX } });
    const codes = new Set<string>();
    row.options.forEach((option, optionIndex) => {
      const at = `${path}.options.${optionIndex}.label`;
      if (codes.has(option.code)) set(at, { key: "duplicate" });
      codes.add(option.code);
      set(at, option.label.trim() ? tooLong(option.label.trim(), LABEL_MAX) : required);
    });
  });

  if (form.featureGrants.length > PART_MAX) set("featureGrants", { key: "rowsMax", params: { max: PART_MAX } });
  form.featureGrants.forEach((row, index) => {
    const at = (field: string) => `featureGrants.${index}.${field}`;
    checkGrant(row, at, set);
    row.bindings.forEach((binding, bindingIndex) => {
      if (binding.source === "CHOICE" && binding.choiceKey && !choiceKeys.has(binding.choiceKey)) set(at(`bindings.${bindingIndex}`), { key: "choiceGone" });
    });
  });

  set("description", tooLong(values.description, TEXT_MAX));
  return issues;
}

/**
 * The editing of one feat in the game master's drawer: the form, the checks before sending (the
 * same rules the API checks, with texts at the field) and saving (create, or only the changed
 * fields with both versions). Built on `useVersionedForm`, like the spell editor.
 */
export function useFeatEditing(options: {
  campaignId: Ref<string | null>;
  /** The feat being edited; null for a new one (or while it loads). */
  feat: Ref<FullFeat | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const libraryRulesets = useLibraryRulesets();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createFeat>) => createFeat(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateFeat>) => updateFeat(...args) });

  const editing = useVersionedForm<FeatForm>({
    stored: () => (options.feat.value ? formOf(options.feat.value) : null),
    blank: () => ({ ...blankForm(), rulesetIds: libraryRulesets.defaults() }),
    key: options.key,
    same,
  });
  const form = editing.form as FeatForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as FeatErrors);
  /** Errors at the fields of the rows, by path (`choices.0.label`). */
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  // A marked field stops being marked once it is changed; the next save checks everything again.
  for (const field of FIELDS) {
    watch(
      () => form[field as keyof FeatForm],
      () => {
        errors[field] = "";
        if ((PART_FIELDS as readonly string[]).includes(field)) clearPartErrors(`${field}.`);
      },
      { deep: true },
    );
  }
  watch(
    () => [form.repeatabilityMode, form.choices.map((row) => [row.key, row.minimumSelections])],
    () => {
      errors.maximumOccurrences = "";
      errors.repeatabilityChoiceKey = "";
    },
    { deep: true },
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
    for (const [path, issue] of checkFeat(form, options.feat.value?.assetId ?? null)) {
      // i18n-dynamic: feats.editor.errors.*
      const message = t(`feats.editor.errors.${issue.key}` as never, issue.params ?? {});
      const [field, ...rest] = path.split(".");
      if (rest.length) {
        partErrors[path] = message;
        if (!errors[field as FeatErrorField]) errors[field as FeatErrorField] = t("feats.editor.errors.rows");
      } else if (!errors[field as FeatErrorField]) errors[field as FeatErrorField] = message;
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names (a rule the form doesn't know), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    if (error.status === 409 && (error.details as { reason?: unknown } | null | undefined)?.reason === "codeTaken") {
      errors.name = t("feats.editor.errors.codeTaken");
      return t("feats.editor.errors.codeTaken");
    }
    if (error.status === 400 && Array.isArray(error.details)) {
      for (const issue of error.details as Array<{ instancePath?: unknown; path?: unknown }>) {
        const path =
          typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
        const first = path[0] === "repeatability" ? (path[1] === "maximumOccurrences" ? "maximumOccurrences" : "repeatabilityChoiceKey") : path[0];
        if (typeof first === "string" && first in FIELD_SECTIONS && !errors[first as FeatErrorField]) {
          errors[first as FeatErrorField] = t("feats.editor.errors.rule");
        }
        if (path.length > 1 && (["choices", "featureGrants"] as readonly string[]).includes(first ?? "")) partErrors[path.join(".")] = t("feats.editor.errors.rule");
      }
      return t("feats.editor.errors.refused");
    }
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored feat, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullFeat | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.feat.value;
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
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateFeatBody,
          ])) as unknown as FullFeat;
        }
        return (await createMutation.mutateAsync([campaignId, libraryRulesets.createBodyIn(createBodyOf(form)) as unknown as CreateFeatBody])) as unknown as FullFeat;
      },
      {
        messageOf,
        reload: () =>
          current ? queryClient.invalidateQueries({ queryKey: editableFeatQuery(campaignId, current.id).queryKey }) : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableFeatQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "feats") });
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

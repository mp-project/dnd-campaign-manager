import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { forbiddenRuleOf } from "@/core/content/forbidden";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { numberOf } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { checkGrant, grantOf, grantRowOf, type GrantRow, plainBindingOf } from "@/modules/features/grants";
import { rulesetIdsOf, rulesetValuesOf, useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import {
  createBackground,
  type CreateBackgroundBody,
  type FullBackground,
  updateBackground,
  type UpdateBackgroundBody,
} from "./api";
import {
  type AbilitiesForm,
  abilitiesOf,
  abilityRuleOf,
  checkAbilities,
  checkEquipment,
  checkFeatGrants,
  checkProficiencies,
  checkSections,
  checkTables,
  EDITION_2024,
  type EquipmentRow,
  equipmentOf,
  type FeatGrantRow,
  featGrantOf,
  type Issue,
  type ProficiencyRow,
  proficiencyOf,
  rowsOf,
  type SectionRow,
  sectionOf,
  type TableRow,
  tableOf,
} from "./backgroundParts";
import { editableBackgroundQuery } from "./queries";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TEXT_MAX = 50_000;
const PART_MAX = 30;

type Grant = FullBackground["featureGrants"][number];
export const CUSTOMIZATION_MODES = ["FIXED", "RULESET_CUSTOMIZABLE"] as const satisfies readonly FullBackground["customizationMode"][];

/**
 * The editor's form, numbers as typed text. What is sent is derived from it (`valuesOf`), so values
 * that no longer apply (coins of a package without coins, ranges of a table without a die) are
 * emptied as the API asks.
 */
export type BackgroundForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  /** Rulesets the content is for (only chosen in the library; none: every ruleset). */
  rulesetIds: string[];
  customizationMode: FullBackground["customizationMode"];
  abilities: AbilitiesForm;
  proficiencyGrants: ProficiencyRow[];
  featGrants: FeatGrantRow[];
  featureGrants: GrantRow[];
  equipmentOptions: EquipmentRow[];
  sections: SectionRow[];
  promptTables: TableRow[];
  description: string;
};

function formOf(background: FullBackground): BackgroundForm {
  return {
    name: background.name,
    summary: background.summary ?? "",
    status: background.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: background.releasedToPlayers,
    rulesetIds: rulesetIdsOf(background),
    customizationMode: background.customizationMode,
    abilities: abilitiesOf(background.abilityRule),
    ...rowsOf(background),
    featureGrants: [...background.featureGrants].sort((a, b) => a.displayOrder - b.displayOrder).map(grantRowOf),
    description: background.description ?? "",
  };
}

/**
 * A new background with the ability rule of the edition: from 2024 on +3 distributed among three
 * abilities, before none (the species raises them).
 */
export function blankForm(edition: number | null): BackgroundForm {
  return {
    name: "",
    summary: "",
    status: "ACTIVE",
    releasedToPlayers: false,
    rulesetIds: [],
    customizationMode: "FIXED",
    abilities: { mode: edition !== null && edition >= EDITION_2024 ? "CHOOSE_2024" : "NONE", increases: [], allowed: ["", "", ""] },
    proficiencyGrants: [],
    featGrants: [],
    featureGrants: [],
    equipmentOptions: [],
    sections: [],
    promptTables: [],
    description: "",
  };
}

/** What the form stands for, as the API's fields: what no longer applies is emptied. */
function valuesOf(form: BackgroundForm) {
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    ...rulesetValuesOf(form.rulesetIds),
    customizationMode: form.customizationMode,
    abilityRule: abilityRuleOf(form.abilities),
    proficiencyGrants: form.proficiencyGrants.map(proficiencyOf),
    featGrants: form.featGrants.map(featGrantOf),
    featureGrants: form.featureGrants.map(
      (row, index): Grant => ({
        ...grantOf(row, index),
        bindings: row.bindings.map((binding) => plainBindingOf(binding) as Grant["bindings"][number]),
      }),
    ),
    equipmentOptions: form.equipmentOptions.map(equipmentOf),
    sections: form.sections.map(sectionOf),
    promptTables: form.promptTables.map(tableOf),
    description: form.description.trim() || null,
  };
}
type Values = ReturnType<typeof valuesOf>;

/** The keys of the form whose errors the editor shows, and the section each one is in. */
export const FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  customizationMode: "basics",
  abilityMode: "abilities",
  abilities: "abilities",
  proficiencyGrants: "proficiencies",
  featGrants: "feat",
  featureGrants: "features",
  equipmentOptions: "equipment",
  sections: "sections",
  promptTables: "tables",
  description: "text",
} as const;
export type BackgroundErrorField = keyof typeof FIELD_SECTIONS;
export type BackgroundErrors = Record<BackgroundErrorField, string>;
export type BackgroundSection = (typeof FIELD_SECTIONS)[BackgroundErrorField] | "picture" | "links" | "history";
const FIELDS = Object.keys(FIELD_SECTIONS) as BackgroundErrorField[];
/** The form's keys and the error fields they clear when they change. */
const CLEARS: Partial<Record<keyof BackgroundForm, BackgroundErrorField[]>> = {
  name: ["name"],
  summary: ["summary"],
  customizationMode: ["customizationMode"],
  abilities: ["abilityMode", "abilities"],
  proficiencyGrants: ["proficiencyGrants"],
  featGrants: ["featGrants"],
  featureGrants: ["featureGrants"],
  equipmentOptions: ["equipmentOptions"],
  sections: ["sections"],
  promptTables: ["promptTables"],
  description: ["description"],
};
/** The definition parts: the API checks them as one, so a changed one sends all of them. */
const DEFINITION = ["abilityRule", "proficiencyGrants", "featGrants", "featureGrants", "equipmentOptions", "sections", "promptTables"] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request, without empty values. */
function createBodyOf(form: BackgroundForm): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: BackgroundForm, base: BackgroundForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changed = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))) as Partial<Values>;
  if (DEFINITION.some((key) => key in changed)) for (const key of DEFINITION) (changed as Record<string, unknown>)[key] = next[key];
  return changed;
}

/**
 * Remarks on the content, never blocking a save (decision of 06.12.): what a background of the
 * campaign's edition usually gives. From 2024 that is an origin feat, two skills and one tool;
 * before, the rules leave it open. Each names the editor section it belongs to.
 */
export type Remark = { section: "proficiencies" | "feat"; key: string };

export function remarksOf(form: BackgroundForm, edition: number | null): Remark[] {
  if (edition === null || edition < EDITION_2024) return [];
  const granted = (type: ProficiencyRow["type"]) =>
    form.proficiencyGrants
      .filter((row) => row.type === type)
      .reduce((sum, row) => sum + (row.selectionMode === "CHOOSE" ? (numberOf(row.choiceCount) ?? 0) : row.options.filter((option) => option.code || option.assetId).length), 0);
  const remarks: Remark[] = [];
  if (granted("SKILL") !== 2) remarks.push({ section: "proficiencies", key: "twoSkills" });
  if (granted("TOOL") !== 1) remarks.push({ section: "proficiencies", key: "oneTool" });
  if (!form.featGrants.length) remarks.push({ section: "feat", key: "originFeat" });
  return remarks;
}

/**
 * The API's rules, as issues by path: the form's fields (`name`, `abilityMode` …) and the rows'
 * fields (`proficiencyGrants.0.choiceCount`, `promptTables.1.options`). `edition` is the year of
 * the campaign's ruleset (null while unknown: its rules are left to the API).
 */
export function checkBackground(form: BackgroundForm, edition: number | null): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const add = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const name = form.name.trim();
  add("name", !name ? { key: "nameRequired" } : name.length > NAME_MAX ? { key: "tooLong", params: { max: NAME_MAX } } : null);
  if (form.summary.trim().length > SUMMARY_MAX) add("summary", { key: "tooLong", params: { max: SUMMARY_MAX } });
  if (edition !== null && edition >= EDITION_2024 && form.customizationMode !== "FIXED") add("customizationMode", { key: "customizeBefore2024" });

  checkAbilities(form.abilities, edition, add);
  checkProficiencies(form.proficiencyGrants, add);
  checkFeatGrants(form.featGrants, edition, add);

  // Grant keys are unique across proficiencies, feats and features; the editor makes them so, a
  // stored clash is named at the later row.
  const keys = new Set<string>();
  for (const [part, rows] of [["proficiencyGrants", form.proficiencyGrants], ["featGrants", form.featGrants], ["featureGrants", form.featureGrants]] as const) {
    rows.forEach((row, index) => {
      // A feature row names it at its feature (the key itself isn't shown).
      if (keys.has(row.key)) add(part === "featureGrants" ? `${part}.${index}.featureAssetId` : `${part}.${index}`, { key: part === "featureGrants" ? "grantKeyTaken" : "duplicate" });
      keys.add(row.key);
    });
  }

  if (form.featureGrants.length > PART_MAX) add("featureGrants", { key: "rowsMax", params: { max: PART_MAX } });
  form.featureGrants.forEach((row, index) => checkGrant(row, (field) => `featureGrants.${index}.${field}`, add));

  checkEquipment(form.equipmentOptions, add);
  checkSections(form.sections, add);
  checkTables(form.promptTables, add);
  if (form.description.trim().length > TEXT_MAX) add("description", { key: "tooLong", params: { max: TEXT_MAX } });
  return issues;
}

/** The error field a path's issue is shown at (`abilities.0.allowed` → `abilities`). */
function fieldOf(path: string): BackgroundErrorField | null {
  const first = path.split(".")[0] ?? "";
  if (first === "abilityRule") return "abilities";
  return first in FIELD_SECTIONS ? (first as BackgroundErrorField) : null;
}

/**
 * The editing of one background in the game master's drawer: the form, the checks before sending
 * (the same rules the API checks, with texts at the field) and saving (create, or only the changed
 * fields with both versions). Built on `useVersionedForm`, like the feat editor.
 */
export function useBackgroundEditing(options: {
  campaignId: Ref<string | null>;
  /** The background being edited; null for a new one (or while it loads). */
  background: Ref<FullBackground | null>;
  /** Edition year of the campaign's ruleset; null while unknown. */
  edition: Ref<number | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const libraryRulesets = useLibraryRulesets();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createBackground>) => createBackground(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateBackground>) => updateBackground(...args) });

  const editing = useVersionedForm<BackgroundForm>({
    stored: () => (options.background.value ? formOf(options.background.value) : null),
    blank: () => ({ ...blankForm(options.edition.value), rulesetIds: libraryRulesets.defaults() }),
    key: options.key,
    same,
  });
  const form = editing.form as BackgroundForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as BackgroundErrors);
  /** Errors at the fields of the rows, by path (`proficiencyGrants.0.choiceCount`). */
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  // A marked field stops being marked once it is changed; the next save checks everything again.
  for (const [key, fields] of Object.entries(CLEARS) as [keyof BackgroundForm, BackgroundErrorField[]][]) {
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
    for (const [path, issue] of checkBackground(form, options.edition.value)) {
      // i18n-dynamic: backgrounds.editor.errors.*
      const message = t(`backgrounds.editor.errors.${issue.key}` as never, issue.params ?? {});
      const field = fieldOf(path);
      if (!field) continue;
      if (path.includes(".")) {
        partErrors[path] = message;
        if (!errors[field]) errors[field] = t("backgrounds.editor.errors.rows");
      } else if (!errors[field]) errors[field] = message;
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names (a rule the form doesn't know), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    if (error.status === 409 && (error.details as { reason?: unknown } | null | undefined)?.reason === "codeTaken") {
      errors.name = t("backgrounds.editor.errors.codeTaken");
      return t("backgrounds.editor.errors.codeTaken");
    }
    // A 400's schema issues, or a 409's rules of referenced content (a feat of another category, a
    // feature that depends on a class level …), each with the rule it breaks where the API names it.
    const issues =
      error.status === 400 && Array.isArray(error.details)
        ? error.details
        : error.status === 409
          ? (error.details as { issues?: unknown } | null | undefined)?.issues
          : null;
    if (Array.isArray(issues) && issues.length > 0) {
      for (const issue of issues as Array<{ instancePath?: unknown; path?: unknown; code?: unknown }>) {
        const apiPath =
          typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
        // The form keeps a feat choice's filter on the row itself (`featGrants.0.featAssetIds`),
        // the API under `optionFilter`.
        const path = apiPath[0] === "featGrants" && apiPath[2] === "optionFilter" ? [...apiPath.slice(0, 2), ...apiPath.slice(3)] : apiPath;
        const field = fieldOf(path.join("."));
        const rule = forbiddenRuleOf(issue.code);
        // i18n-dynamic: backgrounds.editor.errors.forbidden.*
        const message = rule ? t(`backgrounds.editor.errors.forbidden.${rule}` as never) : t("backgrounds.editor.errors.rule");
        if (field && !errors[field]) errors[field] = path.length > 1 ? t("backgrounds.editor.errors.rows") : message;
        if (field && path.length > 1 && field !== "abilities") {
          partErrors[path.join(".")] = message;
          // An entry of a list (`featAssetIds.2`) is shown at its list.
          if (path.length > 3) partErrors[path.slice(0, 3).join(".")] = message;
        }
      }
      return t("backgrounds.editor.errors.refused");
    }
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored background, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullBackground | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.background.value;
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
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateBackgroundBody,
          ])) as unknown as FullBackground;
        }
        return (await createMutation.mutateAsync([campaignId, libraryRulesets.createBodyIn(createBodyOf(form)) as unknown as CreateBackgroundBody])) as unknown as FullBackground;
      },
      {
        messageOf,
        reload: () =>
          current ? queryClient.invalidateQueries({ queryKey: editableBackgroundQuery(campaignId, current.id).queryKey }) : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableBackgroundQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "backgrounds") });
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

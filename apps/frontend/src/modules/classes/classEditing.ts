import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { numberOf } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { checkGrant } from "@/modules/features/grants";

import { type CreateClassBody, createClass, type FullClass, type HitDie, updateClass, type UpdateClassBody } from "./api";
import {
  blankDefinition,
  checkCasting,
  checkChoices,
  checkEquipment,
  checkMulticlass,
  checkProficiencies,
  checkTracks,
  type DefinitionForm,
  definitionFormOf,
  definitionOf,
  type Issue,
  whole,
} from "./classParts";
import { editableClassQuery } from "./queries";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TEXT_MAX = 50_000;
const LEVEL_MAX = 20;

/** The editor's form: basics and text, plus the definition's rows (`classParts.ts`). */
export type ClassForm = DefinitionForm & {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  hitDie: HitDie;
  firstLevelHitPoints: string;
  fixedHitPointsPerLevel: string;
  maximumLevel: string;
  subclassSelectionLevel: string;
  description: string;
};

function formOf(item: FullClass): ClassForm {
  return {
    ...definitionFormOf(item),
    name: item.name,
    summary: item.summary ?? "",
    status: item.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: item.releasedToPlayers,
    hitDie: item.hitDie,
    firstLevelHitPoints: String(item.firstLevelHitPoints),
    fixedHitPointsPerLevel: String(item.fixedHitPointsPerLevel),
    maximumLevel: String(item.maximumLevel),
    subclassSelectionLevel: String(item.subclassSelectionLevel),
    description: item.description ?? "",
  };
}

/** A new class: d8, 8 hit points then 5 per level, 20 levels, the subclass at level 3. */
export function blankForm(): ClassForm {
  return {
    ...blankDefinition(),
    name: "",
    summary: "",
    status: "ACTIVE",
    releasedToPlayers: false,
    hitDie: "D8",
    firstLevelHitPoints: "8",
    fixedHitPointsPerLevel: "5",
    maximumLevel: "20",
    subclassSelectionLevel: "3",
    description: "",
  };
}

const maximumOf = (form: ClassForm) => Math.min(LEVEL_MAX, Math.max(1, Math.trunc(numberOf(form.maximumLevel) ?? LEVEL_MAX) || LEVEL_MAX));

/** What the form stands for, as the API's fields. */
function valuesOf(form: ClassForm) {
  const maximum = maximumOf(form);
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    hitDie: form.hitDie,
    firstLevelHitPoints: numberOf(form.firstLevelHitPoints) ?? 0,
    fixedHitPointsPerLevel: numberOf(form.fixedHitPointsPerLevel) ?? 0,
    maximumLevel: maximum,
    subclassSelectionLevel: numberOf(form.subclassSelectionLevel) ?? 1,
    ...definitionOf(form, maximum, numberOf(form.subclassSelectionLevel) ?? 1),
    description: form.description.trim() || null,
  };
}
type Values = ReturnType<typeof valuesOf>;

/** The keys of the form whose errors the editor shows, and the section each one is in. */
export const FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  firstLevelHitPoints: "basics",
  fixedHitPointsPerLevel: "basics",
  maximumLevel: "basics",
  subclassSelectionLevel: "basics",
  primaryAbilities: "basics",
  proficiencies: "proficiencies",
  equipment: "equipment",
  tracks: "table",
  grants: "features",
  choices: "choices",
  casting: "spellcasting",
  requirements: "multiclass",
  description: "text",
} as const;
export type ClassErrorField = keyof typeof FIELD_SECTIONS;
export type ClassErrors = Record<ClassErrorField, string>;
export type ClassSection = (typeof FIELD_SECTIONS)[ClassErrorField] | "picture" | "links";
const FIELDS = Object.keys(FIELD_SECTIONS) as ClassErrorField[];
/** The form's keys and the error fields they clear when they change. */
const CLEARS: Partial<Record<keyof ClassForm, ClassErrorField[]>> = {
  name: ["name"],
  summary: ["summary"],
  firstLevelHitPoints: ["firstLevelHitPoints"],
  fixedHitPointsPerLevel: ["fixedHitPointsPerLevel"],
  maximumLevel: ["maximumLevel", "subclassSelectionLevel", "grants", "choices", "casting"],
  subclassSelectionLevel: ["subclassSelectionLevel"],
  primaryAbilities: ["primaryAbilities"],
  proficiencies: ["proficiencies"],
  equipment: ["equipment"],
  tracks: ["tracks", "grants"],
  grants: ["grants", "choices"],
  choices: ["choices", "grants"],
  casting: ["casting"],
  requirements: ["requirements"],
  description: ["description"],
};
/** The definition parts and level settings: the API checks them as one, so a changed one sends all of them. */
const DEFINITION = [
  "maximumLevel",
  "subclassSelectionLevel",
  "primaryAbilities",
  "proficiencies",
  "startingEquipment",
  "progressionTracks",
  "levels",
  "choices",
  "spellcasting",
  "multiclass",
] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request, without empty values. */
export function createBodyOf(form: ClassForm): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: ClassForm, base: ClassForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changed = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))) as Partial<Values>;
  if (DEFINITION.some((key) => key in changed)) for (const key of DEFINITION) (changed as Record<string, unknown>)[key] = next[key];
  return changed;
}

/** The error field a path's issue is shown at (`levels.2.featureGrants.0` → `grants`, `spellcasting` → `casting`). */
function fieldOf(path: string): ClassErrorField | null {
  const first = path.split(".")[0] ?? "";
  if (first === "startingEquipment") return "equipment";
  if (first === "progressionTracks") return "tracks";
  if (first === "levels") return "grants";
  if (first === "spellcasting") return "casting";
  if (first === "multiclass") return "requirements";
  if (first === "hitDie") return "firstLevelHitPoints";
  return first in FIELD_SECTIONS ? (first as ClassErrorField) : null;
}

/**
 * The API's rules, as issues by path: the form's fields (`name`, `maximumLevel` …) and the rows'
 * fields (`grants.0.level`, `tracks.1.values.3`, `casting.levels.5.slots.0`).
 */
export function checkClass(form: ClassForm): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const add = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const name = form.name.trim();
  add("name", !name ? { key: "nameRequired" } : name.length > NAME_MAX ? { key: "tooLong", params: { max: NAME_MAX } } : null);
  if (form.summary.trim().length > SUMMARY_MAX) add("summary", { key: "tooLong", params: { max: SUMMARY_MAX } });
  add("firstLevelHitPoints", whole(form.firstLevelHitPoints, 1, 100));
  add("fixedHitPointsPerLevel", whole(form.fixedHitPointsPerLevel, 1, 100));
  add("maximumLevel", whole(form.maximumLevel, 1, LEVEL_MAX));
  const maximum = maximumOf(form);
  add("subclassSelectionLevel", whole(form.subclassSelectionLevel, 1, maximum));
  if (!form.primaryAbilities.length) add("primaryAbilities", { key: "abilityRequired" });

  checkProficiencies(form.proficiencies, add);
  checkEquipment(form.equipment, add);
  checkTracks(form.tracks, maximum, add);

  const choiceKeys = new Set(form.choices.map((choice) => choice.key));
  const keys = new Set<string>();
  form.grants.forEach((row, index) => {
    const at = (field: string) => `grants.${index}.${field}`;
    if (keys.has(row.key)) add(`grants.${index}`, { key: "duplicate" });
    keys.add(row.key);
    add(at("level"), whole(row.level, 1, maximum));
    if (row.choiceKey && !choiceKeys.has(row.choiceKey)) add(at("choiceKey"), { key: "unknownChoice" });
    checkGrant(row, at, add);
  });
  checkChoices(form.choices, form.grants, maximum, add);
  checkCasting(form.casting, maximum, add);
  checkMulticlass(form.requirements, add);
  if (form.description.trim().length > TEXT_MAX) add("description", { key: "tooLong", params: { max: TEXT_MAX } });
  return issues;
}

/**
 * What an API refusal names: a taken code (409 `codeTaken`), or the fields its issues point to (a
 * 400's schema issues, a 409's unavailable references or unfitting bindings). Null for anything else.
 */
function refusalOf(error: unknown): { codeTaken: true } | { fields: ClassErrorField[] } | null {
  if (!isApiError(error)) return null;
  const details = error.details as { reason?: unknown; issues?: unknown } | unknown[] | null | undefined;
  if (error.status === 409 && !Array.isArray(details) && details?.reason === "codeTaken") return { codeTaken: true };
  const issues = Array.isArray(details) ? details : !Array.isArray(details) && Array.isArray(details?.issues) ? details.issues : null;
  if ((error.status !== 400 && error.status !== 409) || !issues) return null;
  const fields: ClassErrorField[] = [];
  for (const issue of issues as Array<{ instancePath?: unknown; path?: unknown }>) {
    const path = typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
    const field = fieldOf(path.join("."));
    if (field && !fields.includes(field)) fields.push(field);
  }
  return { fields };
}

/**
 * The editing of one class in the game master's drawer: the form, the checks before sending (the
 * API's rules, with texts at the field) and saving (create, or only the changed fields with both
 * versions; a changed definition part sends all of them). Built on `useVersionedForm`.
 */
export function useClassEditing(options: { campaignId: Ref<string | null>; item: Ref<FullClass | null>; key: () => unknown }) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createClass>) => createClass(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateClass>) => updateClass(...args) });

  const editing = useVersionedForm<ClassForm>({
    stored: () => (options.item.value ? formOf(options.item.value) : null),
    blank: blankForm,
    key: options.key,
    same,
  });
  const form = editing.form as ClassForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as ClassErrors);
  /** Errors at the fields of the rows, by path (`grants.0.level`). */
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  for (const [key, fields] of Object.entries(CLEARS) as [keyof ClassForm, ClassErrorField[]][]) {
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

  function check(): boolean {
    clearErrors();
    for (const [path, issue] of checkClass(form)) {
      // i18n-dynamic: classes.editor.errors.*
      const message = t(`classes.editor.errors.${issue.key}` as never, issue.params ?? {});
      const field = fieldOf(path);
      if (!field) continue;
      if (path.includes(".")) {
        partErrors[path] = message;
        if (!errors[field]) errors[field] = t("classes.editor.errors.rows");
      } else if (!errors[field]) errors[field] = message;
    }
    return FIELDS.every((field) => !errors[field]);
  }

  function messageOf(error: unknown): string {
    const refusal = refusalOf(error);
    if (!refusal) return t(errorMessageKey(error));
    if ("codeTaken" in refusal) {
      errors.name = t("classes.editor.errors.codeTaken");
      return t("classes.editor.errors.codeTaken");
    }
    for (const field of refusal.fields) if (!errors[field]) errors[field] = t("classes.editor.errors.rule");
    return t("classes.editor.errors.refused");
  }

  /** Saves and returns the stored class, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullClass | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.item.value;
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
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as unknown as UpdateClassBody,
          ])) as unknown as FullClass;
        }
        return (await createMutation.mutateAsync([campaignId, createBodyOf(form) as unknown as CreateClassBody])) as unknown as FullClass;
      },
      {
        messageOf,
        reload: () => (current ? queryClient.invalidateQueries({ queryKey: editableClassQuery(campaignId, current.id).queryKey }) : Promise.resolve()),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableClassQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "classes") });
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


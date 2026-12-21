import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { freeKey, numberOf } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { type CreateSubclassBody, createSubclass, type FullSubclass, updateSubclass, type UpdateSubclassBody } from "./api";
import {
  blankDefinition,
  castingOf,
  checkCasting,
  checkChoices,
  checkGrantRows,
  checkTracks,
  choiceRowOf,
  choicesOf,
  grantRowsOf,
  type Issue,
  levelsOf,
  type SectionForm,
  spellcastingOf,
  trackRowsOf,
  tracksOf,
  whole,
} from "./classParts";
import { editableSubclassQuery } from "./queries";

/**
 * The subclass editor's form: basics and text, the rows it shares with the class editor (table
 * columns, features, choices, spellcasting) and the spells it grants. Everything happens between
 * the level the class chooses the subclass at and the class's highest level, both read from the
 * class (`maximumLevel`, `selectionLevel`; never sent).
 */

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TEXT_MAX = 50_000;

export const SPELL_GRANT_MODES = ["ALWAYS_PREPARED", "ADDED_TO_LIST"] as const;

/** A spell the subclass gives at a class level (domain, oath, circle or patron spells). */
export type SpellGrantRow = { key: string; level: string; spellAssetId: string | null; mode: (typeof SPELL_GRANT_MODES)[number] };

/** What the editor needs of the class: its levels and whether it casts spells itself. */
export type SubclassClass = { id: string; name: string; maximumLevel: number; selectionLevel: number; casts: boolean };

export type SubclassForm = SectionForm & {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  description: string;
  spells: SpellGrantRow[];
  /** The class's subclass level; read from the class, never sent. */
  selectionLevel: string;
};

const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);

function formOf(item: FullSubclass, base: SubclassClass): SubclassForm {
  return {
    maximumLevel: String(base.maximumLevel),
    selectionLevel: String(base.selectionLevel),
    tracks: trackRowsOf(item.progressionTracks as never),
    grants: grantRowsOf(item.levels as never),
    choices: byOrder(item.choices).map((choice) => choiceRowOf(choice as never)),
    casting: castingOf(item.spellcasting),
    spells: byOrder(item.spellGrants).map((grant) => ({ key: grant.key, level: String(grant.level), spellAssetId: grant.spellAssetId, mode: grant.mode })),
    name: item.name,
    summary: item.summary ?? "",
    status: item.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: item.releasedToPlayers,
    description: item.description ?? "",
  };
}

export function blankSubclassForm(base: SubclassClass | null): SubclassForm {
  const { tracks, grants, choices, casting } = blankDefinition();
  return {
    maximumLevel: String(base?.maximumLevel ?? 20),
    selectionLevel: String(base?.selectionLevel ?? 1),
    tracks,
    grants,
    choices,
    casting,
    spells: [],
    name: "",
    summary: "",
    status: "ACTIVE",
    releasedToPlayers: false,
    description: "",
  };
}

export const blankSpellGrant = (rows: readonly { key: string }[], level: string): SpellGrantRow => ({
  key: freeKey("spell", rows),
  level,
  spellAssetId: null,
  mode: "ALWAYS_PREPARED",
});

const levelsOfForm = (form: SubclassForm) => ({
  minimum: Math.max(1, Math.trunc(numberOf(form.selectionLevel) ?? 1) || 1),
  maximum: Math.min(20, Math.max(1, Math.trunc(numberOf(form.maximumLevel) ?? 20) || 20)),
});

/** What the form stands for, as the API's fields; levels only where the subclass grants something. */
function valuesOf(form: SubclassForm) {
  const { maximum } = levelsOfForm(form);
  const used = [...new Set(form.grants.map((row) => numberOf(row.level)).filter((level): level is number => level !== null && Number.isInteger(level)))].sort(
    (a, b) => a - b,
  );
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    levels: levelsOf(form.grants, used),
    progressionTracks: tracksOf(form.tracks, maximum),
    choices: choicesOf(form.choices, form.grants),
    spellcasting: spellcastingOf(form.casting, maximum),
    spellGrants: form.spells.map((row, displayOrder) => ({
      key: row.key,
      level: numberOf(row.level) ?? 0,
      spellAssetId: row.spellAssetId ?? "",
      mode: row.mode,
      displayOrder,
    })),
    description: form.description.trim() || null,
  };
}
type Values = ReturnType<typeof valuesOf>;

/** Definition parts: a change to one sends all of them (they are one unit in conflict checks). */
const DEFINITION = ["levels", "progressionTracks", "choices", "spellcasting", "spellGrants"] as const;

export const SUBCLASS_FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  tracks: "table",
  grants: "features",
  choices: "choices",
  casting: "spellcasting",
  spells: "spells",
  description: "text",
} as const;
export type SubclassErrorField = keyof typeof SUBCLASS_FIELD_SECTIONS;
export type SubclassSection = (typeof SUBCLASS_FIELD_SECTIONS)[SubclassErrorField] | "picture" | "links" | "history";
const FIELDS = Object.keys(SUBCLASS_FIELD_SECTIONS) as SubclassErrorField[];

/** A change to these form keys clears the errors of those fields. */
const CLEARS: Partial<Record<keyof SubclassForm, SubclassErrorField[]>> = {
  name: ["name"],
  summary: ["summary"],
  tracks: ["tracks", "grants"],
  grants: ["grants", "choices"],
  choices: ["choices", "grants"],
  casting: ["casting", "spells"],
  spells: ["spells"],
  description: ["description"],
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createSubclassBodyOf(form: SubclassForm, classId: string): Record<string, unknown> {
  return { classId, ...Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null)) };
}

export function subclassChangesOf(form: SubclassForm, base: SubclassForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changed = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))) as Partial<Values>;
  if (DEFINITION.some((key) => key in changed)) for (const key of DEFINITION) (changed as Record<string, unknown>)[key] = next[key];
  return changed;
}

function fieldOf(path: string): SubclassErrorField | null {
  const first = path.split(".")[0] ?? "";
  if (first === "progressionTracks") return "tracks";
  if (first === "levels") return "grants";
  if (first === "spellcasting") return "casting";
  if (first === "spellGrants") return "spells";
  return first in SUBCLASS_FIELD_SECTIONS ? (first as SubclassErrorField) : null;
}

/**
 * The API's rules, as issues by path: between the class's subclass level and its highest level;
 * spellcasting of its own only for a class that doesn't cast; granted spells need a caster.
 */
export function checkSubclass(form: SubclassForm, classCasts: boolean): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const add = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const name = form.name.trim();
  add("name", !name ? { key: "nameRequired" } : name.length > NAME_MAX ? { key: "tooLong", params: { max: NAME_MAX } } : null);
  if (form.summary.trim().length > SUMMARY_MAX) add("summary", { key: "tooLong", params: { max: SUMMARY_MAX } });
  const levels = levelsOfForm(form);
  checkTracks(form.tracks, levels.maximum, add);
  checkGrantRows(form.grants, form.choices, levels, add);
  checkChoices(form.choices, form.grants, levels.maximum, add, levels.minimum);
  if (form.casting.castingType !== "NONE" && classCasts) add("casting", { key: "classCasts" });
  checkCasting(form.casting, levels.maximum, add, levels.minimum);
  const keys = new Set<string>();
  form.spells.forEach((row, index) => {
    const at = `spells.${index}`;
    if (keys.has(row.key)) add(at, { key: "duplicate" });
    keys.add(row.key);
    add(`${at}.level`, whole(row.level, levels.minimum, levels.maximum));
    if (!row.spellAssetId) add(`${at}.spellAssetId`, { key: "required" });
  });
  if (form.spells.length && !classCasts && form.casting.castingType === "NONE") add("spells", { key: "needsCaster" });
  if (form.description.trim().length > TEXT_MAX) add("description", { key: "tooLong", params: { max: TEXT_MAX } });
  return issues;
}

/** What an API refusal names: a taken code, or the fields its issues point to. Null for anything else. */
function refusalOf(error: unknown): { codeTaken: true } | { fields: SubclassErrorField[] } | null {
  if (!isApiError(error)) return null;
  const details = error.details as { reason?: unknown; issues?: unknown } | unknown[] | null | undefined;
  if (error.status === 409 && !Array.isArray(details) && details?.reason === "codeTaken") return { codeTaken: true };
  const issues = Array.isArray(details) ? details : !Array.isArray(details) && Array.isArray(details?.issues) ? details.issues : null;
  if ((error.status !== 400 && error.status !== 409) || !issues) return null;
  const fields: SubclassErrorField[] = [];
  for (const issue of issues as Array<{ instancePath?: unknown; path?: unknown }>) {
    const path = typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
    const field = fieldOf(path.join("."));
    if (field && !fields.includes(field)) fields.push(field);
  }
  return { fields };
}

/**
 * The editing of one subclass of the campaign in the drawer: the form, the checks before sending
 * and saving (create for the class, or only the changed fields with both versions). Built on
 * `useVersionedForm`; the form waits for the class (`base`), which decides its levels.
 */
export function useSubclassEditing(options: {
  campaignId: Ref<string | null>;
  base: Ref<SubclassClass | null>;
  item: Ref<FullSubclass | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createSubclass>) => createSubclass(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateSubclass>) => updateSubclass(...args) });

  const editing = useVersionedForm<SubclassForm>({
    stored: () => (options.item.value && options.base.value ? formOf(options.item.value, options.base.value) : null),
    blank: () => blankSubclassForm(options.base.value),
    // The class decides the levels: the form starts over once it has loaded.
    key: () => `${options.key()}:${options.base.value ? "class" : "none"}`,
    same,
  });
  const form = editing.form as SubclassForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as Record<SubclassErrorField, string>);
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  for (const [key, fields] of Object.entries(CLEARS) as [keyof SubclassForm, SubclassErrorField[]][]) {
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
    for (const [path, issue] of checkSubclass(form, options.base.value?.casts ?? false)) {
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
      errors.name = t("classes.subclasses.errors.codeTaken");
      return t("classes.subclasses.errors.codeTaken");
    }
    for (const field of refusal.fields) if (!errors[field]) errors[field] = t("classes.editor.errors.rule");
    return t("classes.subclasses.errors.refused");
  }

  /** Saves and returns the stored subclass, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullSubclass | null> {
    const campaignId = options.campaignId.value;
    const base = options.base.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !base || !check()) return null;

    const current = options.item.value;
    let changes: Partial<Values> = {};
    if (current) {
      changes = subclassChangesOf(form, editing.base());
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
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as unknown as UpdateSubclassBody,
          ])) as unknown as FullSubclass;
        }
        return (await createMutation.mutateAsync([campaignId, createSubclassBodyOf(form, base.id) as unknown as CreateSubclassBody])) as unknown as FullSubclass;
      },
      {
        messageOf,
        reload: () => (current ? queryClient.invalidateQueries({ queryKey: editableSubclassQuery(campaignId, current.id).queryKey }) : Promise.resolve()),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableSubclassQuery(campaignId, stored.id).queryKey, stored);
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
    unsaved: editing.unsaved,
    reset,
    save,
  };
}

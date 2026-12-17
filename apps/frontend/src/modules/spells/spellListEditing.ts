import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { rulesetIdsOf, rulesetValuesOf, useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { createSpellList, type CreateSpellListBody, type FullSpellList, updateSpellList, type UpdateSpellListBody } from "./api";
import { editableSpellListQuery } from "./queries";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TEXT_MAX = 50_000;
/** As many spells as a list may hold (`SPELL_LIST_MAX_ENTRIES` of the API). */
export const ENTRIES_MAX = 1_000;

/** The list editor's form; `spellIds` are the asset ids of the spells, in the order they were added. */
export type SpellListForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  /** Rulesets the content is for (only chosen in the library; none: every ruleset). */
  rulesetIds: string[];
  description: string;
  spellIds: string[];
};

export function spellListFormOf(list: FullSpellList): SpellListForm {
  return {
    name: list.name,
    summary: list.summary ?? "",
    status: list.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: list.releasedToPlayers,
    rulesetIds: rulesetIdsOf(list),
    description: list.description ?? "",
    spellIds: [...list.spellIds],
  };
}

export function blankSpellListForm(): SpellListForm {
  return { name: "", summary: "", status: "ACTIVE", releasedToPlayers: false, rulesetIds: [], description: "", spellIds: [] };
}

const trimmed = (value: string) => value.trim() || null;

function valuesOf(form: SpellListForm) {
  return {
    name: form.name.trim(),
    summary: trimmed(form.summary),
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    ...rulesetValuesOf(form.rulesetIds),
    description: trimmed(form.description),
    spellIds: form.spellIds,
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request, without empty values. */
export function createListBodyOf(form: SpellListForm): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function listChangesOf(form: SpellListForm, base: SpellListForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

export type SpellListErrorField = "name" | "summary" | "description" | "spellIds";
export type SpellListErrors = Record<SpellListErrorField, string>;
/** Which editor section shows a field. */
export const LIST_FIELD_SECTIONS: Record<SpellListErrorField, "basics" | "spells" | "text"> = {
  name: "basics",
  summary: "basics",
  spellIds: "spells",
  description: "text",
};
const FIELDS = Object.keys(LIST_FIELD_SECTIONS) as SpellListErrorField[];

type Issue = { key: string; params?: Record<string, number> };

/** The API's rules for a list, as issues by field (`spells.editor.errors.<key>`). */
export function checkSpellList(form: SpellListForm): Map<SpellListErrorField, Issue> {
  const issues = new Map<SpellListErrorField, Issue>();
  const values = valuesOf(form);
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);
  const set = (field: SpellListErrorField, issue: Issue | null) => {
    if (issue) issues.set(field, issue);
  };
  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  set("description", tooLong(values.description, TEXT_MAX));
  if (form.spellIds.length > ENTRIES_MAX) set("spellIds", { key: "rowsMax", params: { max: ENTRIES_MAX } });
  return issues;
}

/**
 * The editing of one of the campaign's own spell lists in the drawer: the form, the checks before
 * sending and saving (create, or only the changed fields with both versions), on `useVersionedForm`
 * like the spell editor.
 */
export function useSpellListEditing(options: {
  campaignId: Ref<string | null>;
  /** The list being edited; null for a new one (or while it loads). */
  list: Ref<FullSpellList | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const libraryRulesets = useLibraryRulesets();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createSpellList>) => createSpellList(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateSpellList>) => updateSpellList(...args) });

  const editing = useVersionedForm<SpellListForm>({
    stored: () => (options.list.value ? spellListFormOf(options.list.value) : null),
    blank: () => ({ ...blankSpellListForm(), rulesetIds: libraryRulesets.defaults() }),
    key: options.key,
    same,
  });
  const form = editing.form as SpellListForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as SpellListErrors);

  // A marked field stops being marked once it is changed; the next save checks everything again.
  for (const field of FIELDS) {
    watch(
      () => form[field],
      () => {
        errors[field] = "";
      },
      { deep: true },
    );
  }

  function clearErrors(): void {
    for (const field of FIELDS) errors[field] = "";
  }

  function reset(): void {
    editing.discard();
    clearErrors();
  }

  function check(): boolean {
    clearErrors();
    for (const [field, issue] of checkSpellList(form)) {
      // i18n-dynamic: spells.editor.errors.*
      errors[field] = t(`spells.editor.errors.${issue.key}` as never, issue.params ?? {});
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names, else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    if (error.status === 409 && (error.details as { reason?: unknown } | null | undefined)?.reason === "codeTaken") {
      errors.name = t("spells.lists.codeTaken");
      return t("spells.lists.codeTaken");
    }
    if (error.status === 400 && Array.isArray(error.details)) {
      for (const issue of error.details as Array<{ instancePath?: unknown; path?: unknown }>) {
        const path =
          typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
        const first = path[0];
        if (typeof first === "string" && first in LIST_FIELD_SECTIONS && !errors[first as SpellListErrorField]) {
          errors[first as SpellListErrorField] = t("spells.editor.errors.rule");
        }
      }
      return t("spells.editor.errors.refused");
    }
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored list, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullSpellList | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.list.value;
    let changes: Partial<Values> = {};
    if (current) {
      changes = listChangesOf(form, editing.base());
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
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateSpellListBody,
          ])) as unknown as FullSpellList;
        }
        return (await createMutation.mutateAsync([campaignId, libraryRulesets.createBodyIn(createListBodyOf(form)) as unknown as CreateSpellListBody])) as FullSpellList;
      },
      {
        messageOf,
        reload: () =>
          current ? queryClient.invalidateQueries({ queryKey: editableSpellListQuery(campaignId, current.id).queryKey }) : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableSpellListQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "spells") });
    return stored;
  }

  return {
    form,
    errors,
    failure: editing.failure,
    conflict: editing.conflict,
    asked: editing.asked,
    busy: editing.busy,
    unsaved: editing.unsaved,
    keep: editing.keep,
    reset,
    save,
  };
}

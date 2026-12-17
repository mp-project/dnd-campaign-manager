import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { freeKey } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { rulesetIdsOf, rulesetValuesOf, useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { type FullFeature, updateCampaignFeature, type UpdateFeatureBody } from "./api";
import { blankParts, checkParts, type FeatureParts, graphOf, type Issue, partsOf } from "./featureParts";
import { FEATURE_TYPES, type FeatureType } from "./model";
import { editableFeatureQuery } from "./queries";

/**
 * The editor of one of the campaign's own features: basics, text with its own sections, and the
 * rule parts (`featureParts.ts`). Saving sends only what changed, with both versions; the rule
 * parts (parameters to supersedes) are one unit in the API's conflict checks, so a change to one
 * sends all of them. Features are created by the short editor (`CreateFeatureDialog`).
 */

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TEXT_MAX = 50_000;
const SECTION_MAX = 20_000;

export const STACKING_MODES = ["NONE", "STACK", "HIGHEST", "REPLACE"] as const;

export type SectionRow = { key: string; title: string; content: string };

export type FeatureForm = FeatureParts & {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  /** Rulesets the content is for (only chosen in the library; none: every ruleset). */
  rulesetIds: string[];
  featureType: FeatureType;
  stackingMode: (typeof STACKING_MODES)[number];
  description: string;
  sections: SectionRow[];
};

export function formOf(feature: FullFeature): FeatureForm {
  return {
    ...partsOf(feature),
    name: feature.name,
    summary: feature.summary ?? "",
    status: feature.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: feature.releasedToPlayers,
    rulesetIds: rulesetIdsOf(feature),
    featureType: (FEATURE_TYPES as readonly string[]).includes(feature.featureType) ? feature.featureType : "PASSIVE",
    stackingMode: feature.stackingMode,
    description: feature.description ?? "",
    sections: [...feature.sections].sort((a, b) => a.displayOrder - b.displayOrder).map((section) => ({ key: section.key, title: section.title, content: section.content })),
  };
}

/** The form before the feature has loaded (the editor shows it only once it has). */
export function blankFeatureForm(): FeatureForm {
  return {
    ...blankParts(),
    name: "",
    summary: "",
    status: "ACTIVE",
    releasedToPlayers: false,
    rulesetIds: [],
    featureType: "PASSIVE",
    stackingMode: "NONE",
    description: "",
    sections: [],
  };
}

export const blankSection = (rows: readonly SectionRow[]): SectionRow => ({ key: freeKey("section", rows), title: "", content: "" });

/** What the form stands for, as the API's fields. */
function valuesOf(form: FeatureForm) {
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    ...rulesetValuesOf(form.rulesetIds),
    featureType: form.featureType,
    stackingMode: form.stackingMode,
    description: form.description.trim() || null,
    sections: form.sections.map((section, displayOrder) => ({ key: section.key, title: section.title.trim(), content: section.content, displayOrder })),
    ...graphOf(form),
  };
}
type Values = ReturnType<typeof valuesOf>;

/** The rule parts: one unit in conflict checks, so a change to one sends all of them. */
const RULE_PARTS = ["parameters", "choices", "resources", "scalingTracks", "activations", "effects", "supersedes"] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function featureChangesOf(form: FeatureForm, base: FeatureForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changed = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))) as Partial<Values>;
  if (RULE_PARTS.some((key) => key in changed)) for (const key of RULE_PARTS) (changed as Record<string, unknown>)[key] = next[key];
  return changed;
}

export const FEATURE_FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  parameters: "parameters",
  choices: "choices",
  resources: "resources",
  tracks: "scaling",
  activations: "activations",
  effects: "effects",
  supersedes: "supersedes",
  description: "text",
  sections: "text",
} as const;
export type FeatureErrorField = keyof typeof FEATURE_FIELD_SECTIONS;
export type FeatureSection = (typeof FEATURE_FIELD_SECTIONS)[FeatureErrorField] | "links" | "history";
const FIELDS = Object.keys(FEATURE_FIELD_SECTIONS) as FeatureErrorField[];

/** A change to these form keys clears the errors of those fields (formulas name other parts). */
const CLEARS: Partial<Record<keyof FeatureForm, FeatureErrorField[]>> = {
  name: ["name"],
  summary: ["summary"],
  parameters: ["parameters", "resources", "activations", "effects"],
  choices: ["choices"],
  resources: ["resources", "activations", "effects"],
  tracks: ["tracks", "resources", "activations", "effects"],
  activations: ["activations", "effects"],
  effects: ["effects"],
  supersedes: ["supersedes"],
  description: ["description"],
  sections: ["sections"],
};

function fieldOf(path: string): FeatureErrorField | null {
  const first = path.split(".")[0] ?? "";
  if (first === "scalingTracks") return "tracks";
  return first in FEATURE_FIELD_SECTIONS ? (first as FeatureErrorField) : null;
}

/** Every rule the API applies before storing, as issues by path. */
export function checkFeature(form: FeatureForm): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const add = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const name = form.name.trim();
  add("name", !name ? { key: "nameRequired" } : name.length > NAME_MAX ? { key: "tooLong", params: { max: NAME_MAX } } : null);
  if (form.summary.trim().length > SUMMARY_MAX) add("summary", { key: "tooLong", params: { max: SUMMARY_MAX } });
  if (form.description.trim().length > TEXT_MAX) add("description", { key: "tooLong", params: { max: TEXT_MAX } });
  form.sections.forEach((section, index) => {
    const title = section.title.trim();
    add(`sections.${index}.title`, !title ? { key: "required" } : title.length > 160 ? { key: "tooLong", params: { max: 160 } } : null);
    if (section.content.length > SECTION_MAX) add(`sections.${index}.content`, { key: "tooLong", params: { max: SECTION_MAX } });
  });
  checkParts(form, add);
  return issues;
}

/** The fields an API refusal points to (by the paths of its issues); null when it names none. */
function refusalOf(error: unknown): FeatureErrorField[] | null {
  if (!isApiError(error) || (error.status !== 400 && error.status !== 409)) return null;
  const details = error.details as { issues?: unknown } | unknown[] | null | undefined;
  const issues = Array.isArray(details) ? details : Array.isArray(details?.issues) ? details.issues : null;
  if (!issues) return null;
  const fields: FeatureErrorField[] = [];
  for (const issue of issues as Array<{ instancePath?: unknown; path?: unknown }>) {
    const path = typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
    const field = fieldOf(path.join("."));
    if (field && !fields.includes(field)) fields.push(field);
  }
  return fields.length ? fields : null;
}

/** The editing of one feature of the campaign: the form, the checks and saving the changes. */
export function useFeatureEditing(options: { campaignId: Ref<string | null>; item: Ref<FullFeature | null> }) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const libraryRulesets = useLibraryRulesets();
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateCampaignFeature>) => updateCampaignFeature(...args) });

  const editing = useVersionedForm<FeatureForm>({
    stored: () => (options.item.value ? formOf(options.item.value) : null),
    blank: () => ({ ...blankFeatureForm(), rulesetIds: libraryRulesets.defaults() }),
    key: () => options.item.value?.id ?? null,
    same,
  });
  const form = editing.form as FeatureForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as Record<FeatureErrorField, string>);
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  for (const [key, fields] of Object.entries(CLEARS) as [keyof FeatureForm, FeatureErrorField[]][]) {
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
    for (const [path, issue] of checkFeature(form)) {
      // i18n-dynamic: features.editor.errors.*
      const message = t(`features.editor.errors.${issue.key}` as never, issue.params ?? {});
      const field = fieldOf(path);
      if (!field) continue;
      if (path.includes(".")) {
        partErrors[path] = message;
        if (!errors[field]) errors[field] = t("features.editor.errors.rows");
      } else if (!errors[field]) errors[field] = message;
    }
    return FIELDS.every((field) => !errors[field]);
  }

  function messageOf(error: unknown): string {
    if (isApiError(error) && error.status === 409 && (error.details as { reason?: unknown } | null)?.reason === "codeTaken") {
      errors.name = t("features.create.errors.codeTaken");
      return t("features.create.errors.codeTaken");
    }
    const fields = refusalOf(error);
    if (!fields) return t(errorMessageKey(error));
    for (const field of fields) if (!errors[field]) errors[field] = t("features.editor.errors.rule");
    return t("features.editor.errors.refused");
  }

  /** Saves and returns the stored feature, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullFeature | null> {
    const campaignId = options.campaignId.value;
    const current = options.item.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !current || !check()) return null;

    const changes = featureChangesOf(form, editing.base());
    if (Object.keys(changes).length === 0) {
      editing.saved.value = true;
      editing.conflict.value = false;
      editing.conflictFields.value = [];
      return current;
    }

    const stored = await editing.submit(
      async () =>
        (await updateMutation.mutateAsync([
          campaignId,
          current.id,
          { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as unknown as UpdateFeatureBody,
        ])) as unknown as FullFeature,
      {
        messageOf,
        reload: () => queryClient.invalidateQueries({ queryKey: editableFeatureQuery(campaignId, current.id).queryKey }),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableFeatureQuery(campaignId, stored.id).queryKey, stored);
    // Content granting the feature shows its name and parameters.
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId) });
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

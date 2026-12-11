import { useMutation, useQueryClient } from "@tanstack/vue-query";
import type { Ref } from "vue";

import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { freeKey } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";

import {
  createStorylineSection,
  type CreateStorylineSectionBody,
  type Storyline,
  type StorylineEndKind,
  type StorylineSection,
  type StorylineSectionKind,
  type StorylineStepType,
  updateStorylineSection,
  type UpdateStorylineSectionBody,
} from "./api";
import { apiIssuesOf, type Issue, LIMITS, RULE_CODES, same, tooLong, tooMany, trimmed, useFieldErrors, wholeOf } from "./editorShared";
import { storylineSectionQuery } from "./queries";

type OutcomeRow = { key: string; label: string };
/** A step of the scene; `duration` minutes typed as text. */
export type StepRow = {
  key: string;
  title: string;
  type: StorylineStepType;
  duration: string;
  description: string;
  locationAssetId: string | null;
  npcAssetId: string | null;
  encounterAssetId: string | null;
};

export type SectionForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  kind: StorylineSectionKind;
  /** "" while not chosen; only ends have one. */
  endKind: StorylineEndKind | "";
  /** "" for no act. */
  actKey: string;
  locationAssetId: string | null;
  readAloud: string;
  description: string;
  gmNotes: string;
  /** Only ends have one. */
  epilogue: string;
  outcomes: OutcomeRow[];
  steps: StepRow[];
};

function sectionFormOf(section: StorylineSection): SectionForm {
  return {
    name: section.name,
    summary: section.summary ?? "",
    status: section.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    kind: section.kind,
    endKind: section.endKind ?? "",
    actKey: section.actKey ?? "",
    locationAssetId: section.locationAssetId,
    readAloud: section.readAloud,
    description: section.description,
    gmNotes: section.gmNotes ?? "",
    epilogue: section.epilogue ?? "",
    outcomes: section.outcomes.map((outcome) => ({ ...outcome })),
    steps: section.steps.map((step) => ({
      key: step.key,
      title: step.title,
      type: step.type,
      duration: step.durationMinutes === null ? "" : String(step.durationMinutes),
      description: step.description,
      locationAssetId: step.locationAssetId,
      npcAssetId: step.npcAssetId,
      encounterAssetId: step.encounterAssetId,
    })),
  };
}

/** A new scene: a draft, by default a plain scene. */
export function blankSectionForm(kind: StorylineSectionKind = "SCENE", actKey = ""): SectionForm {
  return {
    name: "",
    summary: "",
    status: "DRAFT",
    kind,
    endKind: kind === "END" ? "OPEN" : "",
    actKey,
    locationAssetId: null,
    readAloud: "",
    description: "",
    gmNotes: "",
    epilogue: "",
    outcomes: [],
    steps: [],
  };
}

export const blankOutcome = (rows: readonly { key: string }[]): OutcomeRow => ({ key: freeKey("outcome", rows), label: "" });
export const blankStep = (rows: readonly { key: string }[]): StepRow => ({
  key: freeKey("step", rows),
  title: "",
  type: "EXPLORATION",
  duration: "",
  description: "",
  locationAssetId: null,
  npcAssetId: null,
  encounterAssetId: null,
});

/** The scene's values as the API takes them: what only ends have is emptied for the others, and the other way round. */
function valuesOf(form: SectionForm) {
  const end = form.kind === "END";
  return {
    name: form.name.trim(),
    summary: trimmed(form.summary),
    status: form.status,
    kind: form.kind,
    endKind: end ? form.endKind || null : null,
    actKey: form.actKey || null,
    locationAssetId: form.locationAssetId,
    readAloud: form.readAloud,
    description: form.description,
    gmNotes: trimmed(form.gmNotes),
    epilogue: end ? trimmed(form.epilogue) : null,
    outcomes: end ? [] : form.outcomes.map((outcome) => ({ key: outcome.key, label: outcome.label.trim() })),
    steps: form.steps.map((step) => ({
      key: step.key,
      title: step.title.trim(),
      type: step.type,
      durationMinutes: wholeOf(step.duration),
      description: step.description.trim(),
      locationAssetId: step.locationAssetId,
      npcAssetId: step.npcAssetId,
      encounterAssetId: step.encounterAssetId,
    })),
  };
}
type Values = ReturnType<typeof valuesOf>;

function createBodyOf(form: SectionForm): CreateStorylineSectionBody {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null)) as unknown as CreateStorylineSectionBody;
}

/** The changed fields; kind, end kind, epilogue and outcomes go together, since they must fit together. */
function changesOf(form: SectionForm, base: SectionForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changes: Partial<Values> = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
  if ("kind" in changes) Object.assign(changes, { endKind: next.endKind, epilogue: next.epilogue, outcomes: next.outcomes });
  return changes;
}

export type SectionEditorSection = "basics" | "outcomes" | "steps" | "texts";
export function sectionSectionOf(path: string): SectionEditorSection {
  const [first] = path.split(".");
  if (first === "outcomes") return "outcomes";
  if (first === "steps") return "steps";
  if (first === "readAloud" || first === "description" || first === "gmNotes" || first === "epilogue") return "texts";
  return "basics";
}

/** What the scene's storyline says about it: the outcomes its ways start from and whether ways lead on. */
export function waysFrom(storyline: Pick<Storyline, "connections"> | null, sectionId: string | null) {
  const outgoing = sectionId ? (storyline?.connections ?? []).filter((connection) => connection.fromSectionId === sectionId) : [];
  return { count: outgoing.length, outcomeKeys: new Set(outgoing.flatMap((connection) => connection.outcomeKeys)) };
}

/** The API's rules for a scene, as issues by field path (`storylines.editor.errors.<key>`). */
function checkSection(form: SectionForm, storyline: Storyline | null, sectionId: string | null): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const values = valuesOf(form);
  const ways = waysFrom(storyline, sectionId);
  const end = form.kind === "END";

  set("name", values.name ? tooLong(values.name, LIMITS.name) : { key: "nameRequired" });
  set("summary", tooLong(values.summary, LIMITS.summary));
  if (end && !form.endKind) set("endKind", { key: "required" });
  if (end && ways.count > 0) set("kind", { key: "CONNECTION_FROM_END" });
  if (
    form.kind === "START" &&
    storyline?.sections.some((section) => section.id !== sectionId && section.kind === "START" && section.status !== "ARCHIVED")
  ) {
    set("kind", { key: "START_TWICE" });
  }

  if (!end) {
    set("outcomes", tooMany(form.outcomes, LIMITS.outcomes));
    if (storyline?.structure === "LINEAR" && form.outcomes.length > 1) set("outcomes", { key: "LINEAR_OUTCOMES" });
    const kept = new Set(form.outcomes.map((outcome) => outcome.key));
    if ([...ways.outcomeKeys].some((key) => !kept.has(key))) set("outcomes", { key: "OUTCOME_MISSING" });
    for (const outcome of form.outcomes) {
      const label = outcome.label.trim();
      set(`outcomes.${outcome.key}.label`, label ? tooLong(label, LIMITS.outcomeLabel) : { key: "required" });
    }
  }

  set("steps", tooMany(form.steps, LIMITS.steps));
  for (const step of form.steps) {
    const title = step.title.trim();
    set(`steps.${step.key}.title`, title ? tooLong(title, LIMITS.stepTitle) : { key: "required" });
    const minutes = wholeOf(step.duration);
    if (minutes !== null && (Number.isNaN(minutes) || minutes < 1 || minutes > LIMITS.stepDuration)) {
      set(`steps.${step.key}.duration`, { key: "range", params: { min: 1, max: LIMITS.stepDuration } });
    }
    set(`steps.${step.key}.description`, tooLong(step.description.trim(), LIMITS.stepDescription));
  }

  set("readAloud", tooLong(values.readAloud, LIMITS.sectionText));
  set("description", tooLong(values.description, LIMITS.description));
  set("gmNotes", tooLong(values.gmNotes, LIMITS.gmNotes));
  if (end) set("epilogue", tooLong(values.epilogue, LIMITS.sectionText));
  return issues;
}

function valueAt(form: SectionForm, path: string): unknown {
  const [first, second] = path.split(".");
  if (first === "outcomes" || first === "steps") return second ? form[first].find((row) => row.key === second) : form[first];
  if (first === "kind" || first === "endKind") return [form.kind, form.endKind, form.status];
  return (form as Record<string, unknown>)[first ?? ""];
}

const STEP_FIELDS: Record<string, string> = {
  durationMinutes: "duration",
  description: "description",
  locationAssetId: "location",
  npcAssetId: "npc",
  encounterAssetId: "encounter",
};

/** A path of the API (indexes into lists) as a field path of the form; graph rules land at kind or outcomes. */
function formPathOf(path: readonly string[], code: string, form: SectionForm): string | null {
  const [first, second, third] = path;
  if (code === "OUTCOME_MISSING" || code === "LINEAR_OUTCOMES") return "outcomes";
  if (code === "CONNECTION_FROM_END" || code === "START_TWICE" || code === "LINEAR_CONNECTIONS") return "kind";
  if (code === "ACT_MISSING") return "actKey";
  if (first === "steps") {
    const key = second === undefined ? undefined : form.steps[Number(second)]?.key;
    return key ? `steps.${key}.${STEP_FIELDS[third ?? ""] ?? "title"}` : "steps";
  }
  if (first === "outcomes") {
    const key = second === undefined ? undefined : form.outcomes[Number(second)]?.key;
    return key ? `outcomes.${key}.label` : "outcomes";
  }
  const direct = ["name", "summary", "kind", "endKind", "actKey", "locationAssetId", "readAloud", "description", "gmNotes", "epilogue"];
  return first && direct.includes(first) ? first : null;
}

/**
 * The editing of one scene in the drawer: kind (an end with how it turns out and an epilogue), act,
 * place, texts, outcomes and steps. Creates in the storyline of the path or sends only the changed
 * fields with both versions. Ways between scenes belong to the storyline and are edited there.
 */
export function useSectionEditing(options: {
  campaignId: Ref<string | null>;
  storylineId: Ref<string | null>;
  storyline: Ref<Storyline | null>;
  section: Ref<StorylineSection | null>;
  blank: () => SectionForm;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createStorylineSection>) => createStorylineSection(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateStorylineSection>) => updateStorylineSection(...args) });

  const editing = useVersionedForm<SectionForm>({
    stored: () => (options.section.value ? sectionFormOf(options.section.value) : null),
    blank: options.blank,
    key: options.key,
    same,
  });
  const form = editing.form as SectionForm;
  const fieldErrors = useFieldErrors((path) => valueAt(form, path), () => form);

  function reset(): void {
    editing.discard();
    fieldErrors.clear();
  }

  function check(): boolean {
    fieldErrors.clear();
    for (const [path, issue] of checkSection(form, options.storyline.value, options.section.value?.id ?? null)) {
      // i18n-dynamic: storylines.editor.errors.*
      fieldErrors.mark(path, t(`storylines.editor.errors.${issue.key}` as never, issue.params ?? {}));
    }
    return Object.keys(fieldErrors.errors).length === 0;
  }

  function messageOf(error: unknown): string {
    let named = false;
    for (const issue of apiIssuesOf(error)) {
      const field = formPathOf(issue.path, issue.code, form);
      if (!field) continue;
      const known = (RULE_CODES as readonly string[]).includes(issue.code);
      // i18n-dynamic: storylines.editor.errors.*
      fieldErrors.mark(field, known ? t(`storylines.editor.errors.${issue.code}` as never) : t("storylines.editor.errors.rule"));
      named = true;
    }
    return named ? t("storylines.editor.errors.refused") : t(errorMessageKey(error));
  }

  async function save(): Promise<StorylineSection | null> {
    const campaignId = options.campaignId.value;
    const storylineId = options.storylineId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !storylineId || !check()) return null;

    const current = options.section.value;
    const changes = current ? changesOf(form, editing.base()) : null;
    const stored = await editing.submit(
      async () => {
        if (!current) return (await createMutation.mutateAsync([campaignId, storylineId, createBodyOf(form)])) as StorylineSection;
        if (!changes || Object.keys(changes).length === 0) return current;
        return (await updateMutation.mutateAsync([
          campaignId,
          storylineId,
          current.id,
          { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateStorylineSectionBody,
        ])) as unknown as StorylineSection;
      },
      {
        messageOf,
        reload: async () => {
          if (current) await queryClient.invalidateQueries({ queryKey: storylineSectionQuery(campaignId, storylineId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(storylineSectionQuery(campaignId, storylineId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "storylines") });
    return stored;
  }

  return {
    form,
    errors: fieldErrors.errors,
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

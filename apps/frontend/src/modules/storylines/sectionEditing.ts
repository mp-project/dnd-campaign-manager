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
export type StorylineEffect = StorylineSection["effects"][number];
export type EffectType = StorylineEffect["type"];
export const EFFECT_TYPES: readonly EffectType[] = ["FLAG", "QUEST_STATE", "REPUTATION", "ITEM"];
/**
 * What should follow the scene (at one outcome, or at every one: `outcomeKey` ""). One flat row for
 * every kind, numbers typed as text; only the kind's fields are sent.
 */
export type EffectRow = {
  key: string;
  type: EffectType;
  outcomeKey: string;
  note: string;
  flagId: string | null;
  set: boolean;
  questAssetId: string | null;
  state: Extract<StorylineEffect, { type: "QUEST_STATE" }>["state"];
  subjectAssetId: string | null;
  delta: string;
  itemAssetId: string | null;
  quantity: string;
};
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
  effects: EffectRow[];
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
    effects: section.effects.map(effectRowOf),
  };
}

function effectRowOf(effect: StorylineEffect): EffectRow {
  const row = { ...blankEffect([], effect.type, effect.outcomeKey ?? ""), key: effect.key, note: effect.note ?? "" };
  switch (effect.type) {
    case "FLAG":
      return { ...row, flagId: effect.flagId, set: effect.set };
    case "QUEST_STATE":
      return { ...row, questAssetId: effect.questAssetId, state: effect.state };
    case "REPUTATION":
      return { ...row, subjectAssetId: effect.subjectAssetId, delta: effect.delta > 0 ? `+${effect.delta}` : String(effect.delta) };
    case "ITEM":
      return { ...row, itemAssetId: effect.itemAssetId, quantity: String(effect.quantity) };
  }
}

export const blankEffect = (rows: readonly { key: string }[], type: EffectType = "FLAG", outcomeKey = ""): EffectRow => ({
  key: freeKey("effect", rows),
  type,
  outcomeKey,
  note: "",
  flagId: null,
  set: true,
  questAssetId: null,
  state: "COMPLETED",
  subjectAssetId: null,
  delta: "",
  itemAssetId: null,
  quantity: "1",
});

/** A signed whole number typed as text ("+5", "-3", "5"): null when empty, NaN when it is none. */
export function signedOf(value: string): number | null {
  const typed = value.trim().replace("\u2212", "-");
  if (!typed) return null;
  return /^[+-]?\d+$/.test(typed) ? Number(typed) : Number.NaN;
}

/** An effect as the API takes it (only its kind's fields). */
function effectOf(row: EffectRow, end: boolean): StorylineEffect {
  const base = { key: row.key, outcomeKey: end ? null : row.outcomeKey || null, note: trimmed(row.note) };
  switch (row.type) {
    case "FLAG":
      return { ...base, type: "FLAG", flagId: row.flagId ?? "", set: row.set };
    case "QUEST_STATE":
      return { ...base, type: "QUEST_STATE", questAssetId: row.questAssetId ?? "", state: row.state };
    case "REPUTATION":
      return { ...base, type: "REPUTATION", subjectAssetId: row.subjectAssetId ?? "", delta: signedOf(row.delta) ?? 0 };
    case "ITEM":
      return { ...base, type: "ITEM", itemAssetId: row.itemAssetId ?? "", quantity: wholeOf(row.quantity) ?? 0 };
  }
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
    effects: [],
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
    effects: form.effects.map((row) => effectOf(row, end)),
  };
}
type Values = ReturnType<typeof valuesOf>;

function createBodyOf(form: SectionForm): CreateStorylineSectionBody {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null)) as unknown as CreateStorylineSectionBody;
}

/** The changed fields; kind, end kind, epilogue, outcomes and effects go together, since they must fit together. */
function changesOf(form: SectionForm, base: SectionForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changes: Partial<Values> = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
  if ("kind" in changes || "outcomes" in changes) {
    Object.assign(changes, { endKind: next.endKind, epilogue: next.epilogue, outcomes: next.outcomes, effects: next.effects });
  }
  return changes;
}

export type SectionEditorSection = "basics" | "outcomes" | "effects" | "steps" | "texts";
export function sectionSectionOf(path: string): SectionEditorSection {
  const [first] = path.split(".");
  if (first === "outcomes") return "outcomes";
  if (first === "steps") return "steps";
  if (first === "effects") return "effects";
  if (first === "readAloud" || first === "description" || first === "gmNotes" || first === "epilogue") return "texts";
  return "basics";
}

/** What the scene's storyline says about it: the outcomes its ways start from and whether ways lead on. */
export function waysFrom(storyline: Pick<Storyline, "connections"> | null, sectionId: string | null) {
  const outgoing = sectionId ? (storyline?.connections ?? []).filter((connection) => connection.fromSectionId === sectionId) : [];
  return { count: outgoing.length, outcomeKeys: new Set(outgoing.flatMap((connection) => connection.outcomeKeys)) };
}

/** The API's rules for a scene, as issues by field path (`storylines.editor.errors.<key>`). */
export function checkSection(form: SectionForm, storyline: Storyline | null, sectionId: string | null): Map<string, Issue> {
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

  set("effects", tooMany(form.effects, LIMITS.effects));
  const outcomeKeys = new Set(end ? [] : form.outcomes.map((outcome) => outcome.key));
  for (const effect of form.effects) {
    const at = `effects.${effect.key}`;
    if (effect.outcomeKey && !outcomeKeys.has(effect.outcomeKey)) set(`${at}.outcome`, { key: "EFFECT_OUTCOME_MISSING" });
    if (effect.type === "FLAG" && !effect.flagId) set(`${at}.flag`, { key: "required" });
    if (effect.type === "QUEST_STATE" && !effect.questAssetId) set(`${at}.quest`, { key: "required" });
    if (effect.type === "REPUTATION") {
      if (!effect.subjectAssetId) set(`${at}.subject`, { key: "required" });
      const delta = signedOf(effect.delta);
      if (delta === null || Number.isNaN(delta) || delta === 0 || Math.abs(delta) > 100) set(`${at}.delta`, { key: "delta" });
    }
    if (effect.type === "ITEM") {
      if (!effect.itemAssetId) set(`${at}.item`, { key: "required" });
      const quantity = wholeOf(effect.quantity);
      if (quantity === null || Number.isNaN(quantity) || quantity < 1 || quantity > LIMITS.effectQuantity) {
        set(`${at}.quantity`, { key: "range", params: { min: 1, max: LIMITS.effectQuantity } });
      }
    }
    set(`${at}.note`, tooLong(effect.note.trim(), LIMITS.effectNote));
  }

  set("readAloud", tooLong(values.readAloud, LIMITS.sectionText));
  set("description", tooLong(values.description, LIMITS.description));
  set("gmNotes", tooLong(values.gmNotes, LIMITS.gmNotes));
  if (end) set("epilogue", tooLong(values.epilogue, LIMITS.sectionText));
  return issues;
}

function valueAt(form: SectionForm, path: string): unknown {
  const [first, second] = path.split(".");
  if (first === "outcomes" || first === "steps" || first === "effects") return second ? form[first].find((row) => row.key === second) : form[first];
  if (first === "kind" || first === "endKind") return [form.kind, form.endKind, form.status];
  return (form as Record<string, unknown>)[first ?? ""];
}

const EFFECT_FIELDS: Record<string, string> = {
  outcomeKey: "outcome",
  note: "note",
  flagId: "flag",
  questAssetId: "quest",
  state: "quest",
  subjectAssetId: "subject",
  delta: "delta",
  itemAssetId: "item",
  quantity: "quantity",
};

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
  if (first === "effects") {
    const key = second === undefined ? undefined : form.effects[Number(second)]?.key;
    return key ? `effects.${key}.${EFFECT_FIELDS[third ?? ""] ?? "outcome"}` : "effects";
  }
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
 * place, texts, outcomes, what should follow them (effects) and steps. Creates in the storyline of the path or sends only the changed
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

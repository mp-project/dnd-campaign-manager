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
import { isMusicField, musicIssueKey } from "@/modules/audio/musicFields";

import { apiIssuesOf, type Issue, LIMITS, RULE_CODES, same, tooLong, tooMany, trimmed, useFieldErrors, wholeOf } from "./editorShared";
import type { StorylineCondition } from "./conditions";
import { editableStorylineSectionQuery } from "./queries";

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

/**
 * How the scene looks when its condition holds: each text or the steps either its own or (null)
 * like the scene itself.
 */
export type VariantRow = {
  key: string;
  label: string;
  condition: StorylineCondition | null;
  readAloud: string | null;
  description: string | null;
  gmNotes: string | null;
  steps: StepRow[] | null;
};
/** The parts a variant may have of its own. */
export type VariantPart = "readAloud" | "description" | "gmNotes" | "steps";
export const VARIANT_PARTS: readonly VariantPart[] = ["readAloud", "description", "gmNotes", "steps"];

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
  variants: VariantRow[];
  /** Only side scenes have these two. */
  entryCondition: StorylineCondition | null;
  repeatable: boolean;
  /** Only ends lead into another storyline. */
  nextStorylineAssetId: string | null;
  /** Null: the storyline's playlist plays. */
  playlistAssetId: string | null;
  ambienceAssetIds: string[];
};

type StoredStep = StorylineSection["steps"][number];
const stepRowOf = (step: StoredStep): StepRow => ({
  key: step.key,
  title: step.title,
  type: step.type,
  duration: step.durationMinutes === null ? "" : String(step.durationMinutes),
  description: step.description,
  locationAssetId: step.locationAssetId,
  npcAssetId: step.npcAssetId,
  encounterAssetId: step.encounterAssetId,
});
const stepOf = (step: StepRow) => ({
  key: step.key,
  title: step.title.trim(),
  type: step.type,
  durationMinutes: wholeOf(step.duration),
  description: step.description.trim(),
  locationAssetId: step.locationAssetId,
  npcAssetId: step.npcAssetId,
  encounterAssetId: step.encounterAssetId,
});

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
    steps: section.steps.map(stepRowOf),
    effects: section.effects.map(effectRowOf),
    variants: section.variants.map((variant) => ({
      key: variant.key,
      label: variant.label,
      condition: variant.condition,
      readAloud: variant.readAloud,
      description: variant.description,
      gmNotes: variant.gmNotes,
      steps: variant.steps?.map(stepRowOf) ?? null,
    })),
    entryCondition: section.entryCondition,
    repeatable: section.repeatable,
    playlistAssetId: section.playlistAssetId,
    ambienceAssetIds: [...section.ambienceAssetIds],
    nextStorylineAssetId: section.nextStorylineAssetId,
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
    variants: [],
    entryCondition: null,
    repeatable: false,
    nextStorylineAssetId: null,
    playlistAssetId: null,
    ambienceAssetIds: [],
  };
}

export const blankVariant = (rows: readonly { key: string }[], label: string): VariantRow => ({
  key: freeKey("variant", rows),
  label,
  condition: null,
  readAloud: null,
  description: null,
  gmNotes: null,
  steps: null,
});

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

/**
 * The scene's values as the API takes them: what only ends have is emptied for the others, and the
 * other way round; likewise what only side scenes have.
 */
function valuesOf(form: SectionForm) {
  const end = form.kind === "END";
  const side = form.kind === "SIDE";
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
    steps: form.steps.map(stepOf),
    effects: form.effects.map((row) => effectOf(row, end)),
    variants: form.variants.map((variant) => ({
      key: variant.key,
      label: variant.label.trim(),
      condition: variant.condition,
      readAloud: variant.readAloud,
      description: variant.description,
      gmNotes: variant.gmNotes === null ? null : variant.gmNotes.trim(),
      steps: variant.steps?.map(stepOf) ?? null,
    })),
    entryCondition: side ? form.entryCondition : null,
    repeatable: side && form.repeatable,
    nextStorylineAssetId: end ? form.nextStorylineAssetId : null,
    playlistAssetId: form.playlistAssetId,
    ambienceAssetIds: form.ambienceAssetIds,
  };
}
type Values = ReturnType<typeof valuesOf>;

export function createBodyOf(form: SectionForm): CreateStorylineSectionBody {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null)) as unknown as CreateStorylineSectionBody;
}

/**
 * The changed fields; kind, end kind, epilogue, outcomes, effects, entry condition, repeatable and
 * next storyline go together, since they must fit together.
 */
export function changesOf(form: SectionForm, base: SectionForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changes: Partial<Values> = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
  if ("kind" in changes || "outcomes" in changes) {
    Object.assign(changes, {
      endKind: next.endKind,
      epilogue: next.epilogue,
      outcomes: next.outcomes,
      effects: next.effects,
      entryCondition: next.entryCondition,
      repeatable: next.repeatable,
      nextStorylineAssetId: next.nextStorylineAssetId,
    });
  }
  return changes;
}

export type SectionEditorSection = "basics" | "outcomes" | "effects" | "steps" | "texts" | "variants" | "music";
export function sectionSectionOf(path: string): SectionEditorSection {
  const [first] = path.split(".");
  if (first === "variants") return "variants";
  if (first === "outcomes") return "outcomes";
  if (first === "steps") return "steps";
  if (first === "effects") return "effects";
  if (first === "readAloud" || first === "description" || first === "gmNotes" || first === "epilogue") return "texts";
  if (first === "playlistAssetId" || first === "ambienceAssetIds") return "music";
  // Entry condition, repeatable and the next storyline sit with the kind.
  return "basics";
}

/** What the scene's storyline says about it: the outcomes its ways start from, whether ways lead on and how many lead to it. */
export function waysFrom(storyline: Pick<Storyline, "connections"> | null, sectionId: string | null) {
  const connections = sectionId ? (storyline?.connections ?? []) : [];
  const outgoing = connections.filter((connection) => connection.fromSectionId === sectionId);
  return {
    count: outgoing.length,
    incoming: connections.filter((connection) => connection.toSectionId === sectionId).length,
    outcomeKeys: new Set(outgoing.flatMap((connection) => connection.outcomeKeys)),
  };
}

/** The API's rules for a scene, as issues by field path (`storylines.editor.errors.<key>`). */
/** The outcome keys of scene `sectionId` a condition names (in any depth). */
export function outcomesNamedIn(condition: StorylineCondition | null, sectionId: string): string[] {
  if (!condition) return [];
  if (condition.type === "ALL" || condition.type === "ANY") return condition.conditions.flatMap((inner) => outcomesNamedIn(inner, sectionId));
  if (condition.type === "NOT") return outcomesNamedIn(condition.condition, sectionId);
  return condition.type === "OUTCOME" && condition.sectionId === sectionId ? condition.outcomeKeys : [];
}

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
  if (end && storyline && form.nextStorylineAssetId === storyline.assetId) set("nextStorylineAssetId", { key: "NEXT_STORYLINE_SELF" });
  if (form.kind === "SIDE" && ways.count + ways.incoming > 0) set("kind", { key: "CONNECTION_SIDE" });
  if (
    form.kind === "START" &&
    storyline?.sections.some((section) => section.id !== sectionId && section.kind === "START" && section.status !== "ARCHIVED")
  ) {
    set("kind", { key: "START_TWICE" });
  }

  // Outcomes its ways start from, or its own variants' and entry condition name, must stay (an end has none).
  const kept = new Set(end ? [] : form.outcomes.map((outcome) => outcome.key));
  const ownConditions = [...form.variants.map((variant) => variant.condition), form.kind === "SIDE" ? form.entryCondition : null];
  const named = sectionId ? ownConditions.flatMap((condition) => outcomesNamedIn(condition, sectionId)) : [];
  if ([...ways.outcomeKeys, ...named].some((key) => !kept.has(key))) set("outcomes", { key: "OUTCOME_MISSING" });
  if (!end) {
    set("outcomes", tooMany(form.outcomes, LIMITS.outcomes));
    if (storyline?.structure === "LINEAR" && form.kind !== "SIDE" && form.outcomes.length > 1) set("outcomes", { key: "LINEAR_OUTCOMES" });
    for (const outcome of form.outcomes) {
      const label = outcome.label.trim();
      set(`outcomes.${outcome.key}.label`, label ? tooLong(label, LIMITS.outcomeLabel) : { key: "required" });
    }
  }

  const checkSteps = (steps: readonly StepRow[], at: string) => {
    set(at, tooMany(steps, LIMITS.steps));
    for (const step of steps) {
      const title = step.title.trim();
      set(`${at}.${step.key}.title`, title ? tooLong(title, LIMITS.stepTitle) : { key: "required" });
      const minutes = wholeOf(step.duration);
      if (minutes !== null && (Number.isNaN(minutes) || minutes < 1 || minutes > LIMITS.stepDuration)) {
        set(`${at}.${step.key}.duration`, { key: "range", params: { min: 1, max: LIMITS.stepDuration } });
      }
      set(`${at}.${step.key}.description`, tooLong(step.description.trim(), LIMITS.stepDescription));
    }
  };
  checkSteps(form.steps, "steps");

  set("variants", tooMany(form.variants, LIMITS.variants));
  for (const variant of form.variants) {
    const at = `variants.${variant.key}`;
    const label = variant.label.trim();
    set(`${at}.label`, label ? tooLong(label, LIMITS.variantLabel) : { key: "required" });
    set(`${at}.readAloud`, tooLong(variant.readAloud, LIMITS.sectionText));
    set(`${at}.description`, tooLong(variant.description, LIMITS.description));
    set(`${at}.gmNotes`, tooLong(variant.gmNotes, LIMITS.gmNotes));
    if (variant.steps) checkSteps(variant.steps, `${at}.steps`);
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
  const [first, second, third] = path.split(".");
  if (first === "variants") {
    const variant = second ? form.variants.find((row) => row.key === second) : undefined;
    if (!second) return form.variants;
    // One step of the variant: its message goes when that step changes, not when any other does.
    const step = path.split(".")[3];
    if (third === "steps" && step) return variant?.steps?.find((row) => row.key === step);
    return third ? (variant as Record<string, unknown> | undefined)?.[third] : variant;
  }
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
export function formPathOf(path: readonly string[], code: string, form: SectionForm, ownOutcome: boolean): string | null {
  const [first, second, third] = path;
  if (first === "variants" && !(code === "OUTCOME_MISSING" && ownOutcome)) {
    const key = second === undefined ? undefined : form.variants[Number(second)]?.key;
    if (!key) return "variants";
    if (third === "steps") {
      const step = path[3] === undefined ? undefined : form.variants[Number(second)]?.steps?.[Number(path[3])]?.key;
      return step ? `variants.${key}.steps.${step}.${STEP_FIELDS[path[4] ?? ""] ?? "title"}` : `variants.${key}.steps`;
    }
    return `variants.${key}.${third === "condition" ? "condition" : third && ["label", "readAloud", "description", "gmNotes"].includes(third) ? third : "label"}`;
  }
  if (code === "OUTCOME_MISSING" || code === "LINEAR_OUTCOMES") return "outcomes";
  if (first === "entryCondition") return "entryCondition";
  if (code === "CONNECTION_FROM_END" || code === "CONNECTION_SIDE" || code === "START_TWICE" || code === "LINEAR_CONNECTIONS") return "kind";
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
  const direct = [
    "name",
    "summary",
    "kind",
    "endKind",
    "actKey",
    "locationAssetId",
    "readAloud",
    "description",
    "gmNotes",
    "epilogue",
    "repeatable",
    "nextStorylineAssetId",
    "playlistAssetId",
    "ambienceAssetIds",
  ];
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
      // An outcome of this scene some condition names (its own variants' too) is named at the outcomes.
      const ownOutcome = !issue.sectionId || issue.sectionId === options.section.value?.id;
      const field = formPathOf(issue.path, issue.code, form, ownOutcome);
      if (!field) continue;
      const known = (RULE_CODES as readonly string[]).includes(issue.code);
      // i18n-dynamic: storylines.editor.errors.*
      fieldErrors.mark(
        field,
        isMusicField(field) ? t(musicIssueKey(issue.code)) : known ? t(`storylines.editor.errors.${issue.code}` as never) : t("storylines.editor.errors.rule"),
      );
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
          if (current) await queryClient.invalidateQueries({ queryKey: editableStorylineSectionQuery(campaignId, storylineId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableStorylineSectionQuery(campaignId, storylineId, stored.id).queryKey, stored);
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

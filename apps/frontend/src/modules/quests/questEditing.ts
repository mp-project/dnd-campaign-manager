import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { CURRENCIES } from "@/core/rules/vocabulary";
import { freeKey } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { type ContentAudience, type ContentShare, shareAudienceOf, syncSavedContentShare } from "@/modules/content-shares/api";

import {
  createQuest,
  type CreateQuestBody,
  type FullQuest,
  type QuestItemRole,
  type QuestPrerequisite,
  type QuestState,
  type QuestType,
  updateQuest,
  type UpdateQuestBody,
} from "./api";
import { editableQuestQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const DESCRIPTION_MAX = 50_000;
const GM_NOTES_MAX = 20_000;
const GOALS_MAX = 50;
const GOAL_TEXT_MAX = 300;
const PREREQUISITES_MAX = 20;
const PREREQUISITE_TEXT_MAX = 300;
const ITEMS_MAX = 30;
const REWARD_ITEMS_MAX = 30;
const REWARD_REPUTATION_MAX = 20;
const REWARD_TEXT_MAX = 500;
const EXPERIENCE_MAX = 10_000_000;
const COINS_MAX = 100_000_000;
const QUANTITY_MAX = 10_000;
const RUNS_MAX = 100;

type Currency = (typeof CURRENCIES)[number];
type PrerequisiteKind = QuestPrerequisite["kind"];

export const PREREQUISITE_KINDS = ["LEVEL", "QUEST", "ITEM", "REPUTATION", "OTHER"] as const satisfies readonly PrerequisiteKind[];

type GoalRow = { key: string; text: string; done: boolean; optional: boolean; hidden: boolean };
/** One row for every kind; only the values of its kind are sent (`assetId` is the quest, item or subject). */
export type PrerequisiteRow = {
  key: string;
  kind: PrerequisiteKind;
  level: string;
  assetId: string | null;
  state: QuestState;
  minPoints: string;
  text: string;
};
type ItemRow = { key: string; itemAssetId: string | null; role: QuestItemRole };
type RewardItemRow = { key: string; itemAssetId: string | null; quantity: string };
type ReputationRow = { key: string; subjectAssetId: string | null; success: string; failure: string };

export type QuestForm = {
  name: string;
  type: QuestType;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  /** Who sees the quest: game master and editors only, every player, or the chosen players (its share). */
  audience: ContentAudience;
  recipientMemberIds: string[];
  giverAssetId: string | null;
  handInAssetId: string | null;
  locationAssetId: string | null;
  goals: GoalRow[];
  prerequisites: PrerequisiteRow[];
  items: ItemRow[];
  /** Numbers typed as text; empty for none. */
  experience: string;
  coins: Record<Currency, string>;
  rewardItems: RewardItemRow[];
  rewardOther: string;
  reputation: ReputationRow[];
  repeatable: boolean;
  maxRuns: string;
  description: string;
  gmNotes: string;
};

const noCoins = (): Record<Currency, string> => Object.fromEntries(CURRENCIES.map((currency) => [currency, ""])) as Record<Currency, string>;
const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export function blankPrerequisite(rows: readonly { key: string }[]): PrerequisiteRow {
  return { key: freeKey("p", rows), kind: "LEVEL", level: "", assetId: null, state: "COMPLETED", minPoints: "", text: "" };
}

function prerequisiteRowOf(entry: QuestPrerequisite): PrerequisiteRow {
  const row = { ...blankPrerequisite([]), key: entry.key, kind: entry.kind };
  switch (entry.kind) {
    case "LEVEL":
      return { ...row, level: String(entry.level) };
    case "QUEST":
      return { ...row, assetId: entry.questAssetId, state: entry.state };
    case "ITEM":
      return { ...row, assetId: entry.itemAssetId };
    case "REPUTATION":
      return { ...row, assetId: entry.subjectAssetId, minPoints: String(entry.minPoints) };
    case "OTHER":
      return { ...row, text: entry.text };
  }
}

export function questFormOf(quest: FullQuest, share: ContentShare | null): QuestForm {
  const coins = noCoins();
  for (const entry of quest.rewards.coins) coins[entry.currency] = String(entry.amount);
  return {
    name: quest.name,
    type: quest.type,
    summary: quest.summary ?? "",
    status: quest.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    audience: share ? share.audience : "GM",
    recipientMemberIds: share ? [...share.recipientMemberIds] : [],
    giverAssetId: quest.giverAssetId,
    handInAssetId: quest.handInAssetId,
    locationAssetId: quest.locationAssetId,
    goals: quest.goals.map((goal) => ({ ...goal })),
    prerequisites: quest.prerequisites.map(prerequisiteRowOf),
    items: quest.items.map((item, index) => ({ key: `i_${index + 1}`, ...item })),
    experience: text(quest.rewards.experience),
    coins,
    rewardItems: quest.rewards.items.map((item, index) => ({ key: `r_${index + 1}`, itemAssetId: item.itemAssetId, quantity: String(item.quantity) })),
    rewardOther: quest.rewards.other ?? "",
    reputation: quest.rewards.reputation.map((entry, index) => ({
      key: `rep_${index + 1}`,
      subjectAssetId: entry.subjectAssetId,
      success: text(entry.success),
      failure: text(entry.failure),
    })),
    repeatable: quest.repeatable,
    maxRuns: text(quest.maxRuns),
    description: quest.description,
    gmNotes: quest.gmNotes ?? "",
  };
}

export function blankQuestForm(): QuestForm {
  return {
    name: "",
    type: "SIDE",
    summary: "",
    status: "ACTIVE",
    audience: "GM",
    recipientMemberIds: [],
    giverAssetId: null,
    handInAssetId: null,
    locationAssetId: null,
    goals: [],
    prerequisites: [],
    items: [],
    experience: "",
    coins: noCoins(),
    rewardItems: [],
    rewardOther: "",
    reputation: [],
    repeatable: false,
    maxRuns: "",
    description: "",
    gmNotes: "",
  };
}

const trimmed = (value: string) => value.trim() || null;
/** A whole number typed as text: null when empty, NaN when it is none (refused by `checkQuest`). */
function wholeOf(value: string): number | null {
  const typed = value.trim().replace("−", "-").replace(/^\+/, "");
  if (!typed) return null;
  return /^-?\d+$/.test(typed) ? Number(typed) : Number.NaN;
}

function prerequisiteOf(row: PrerequisiteRow): QuestPrerequisite {
  switch (row.kind) {
    case "LEVEL":
      return { key: row.key, kind: "LEVEL", level: wholeOf(row.level) ?? Number.NaN };
    case "QUEST":
      return { key: row.key, kind: "QUEST", questAssetId: row.assetId ?? "", state: row.state };
    case "ITEM":
      return { key: row.key, kind: "ITEM", itemAssetId: row.assetId ?? "" };
    case "REPUTATION":
      return { key: row.key, kind: "REPUTATION", subjectAssetId: row.assetId ?? "", minPoints: wholeOf(row.minPoints) ?? Number.NaN };
    case "OTHER":
      return { key: row.key, kind: "OTHER", text: row.text.trim() };
  }
}

/** The quest's values as the API takes them (without the share, which has its own route). */
function valuesOf(form: QuestForm) {
  return {
    name: form.name.trim(),
    type: form.type,
    summary: trimmed(form.summary),
    status: form.status,
    giverAssetId: form.giverAssetId,
    handInAssetId: form.handInAssetId,
    locationAssetId: form.locationAssetId,
    goals: form.goals.map((goal) => ({ ...goal, text: goal.text.trim() })),
    prerequisites: form.prerequisites.map(prerequisiteOf),
    items: form.items.map((item) => ({ itemAssetId: item.itemAssetId ?? "", role: item.role })),
    rewards: {
      experience: wholeOf(form.experience),
      coins: CURRENCIES.flatMap((currency) => {
        const amount = wholeOf(form.coins[currency]);
        return amount === null ? [] : [{ currency, amount }];
      }),
      items: form.rewardItems.map((item) => ({ itemAssetId: item.itemAssetId ?? "", quantity: wholeOf(item.quantity) ?? 1 })),
      other: trimmed(form.rewardOther),
      reputation: form.reputation.map((entry) => ({
        subjectAssetId: entry.subjectAssetId ?? "",
        success: wholeOf(entry.success),
        failure: wholeOf(entry.failure),
      })),
    },
    repeatable: form.repeatable,
    // Only a repeatable quest has a number of runs.
    maxRuns: form.repeatable ? wholeOf(form.maxRuns) : null,
    description: form.description,
    gmNotes: trimmed(form.gmNotes),
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request: empty optional values left out. */
export function createBodyOf(form: QuestForm): CreateQuestBody {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null)) as CreateQuestBody;
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: QuestForm, base: QuestForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

export type QuestSection = "basics" | "visibility" | "parties" | "goals" | "prerequisites" | "items" | "rewards" | "texts";
/** The section of a field path (`goals.<key>.text`, `rewards.reputation.<key>.subject` …). */
export function sectionOf(path: string): QuestSection {
  const [first] = path.split(".");
  if (first === "recipientMemberIds") return "visibility";
  if (first === "giverAssetId" || first === "handInAssetId" || first === "locationAssetId") return "parties";
  if (first === "goals" || first === "prerequisites" || first === "items") return first;
  if (first === "rewards") return "rewards";
  if (first === "description" || first === "gmNotes") return "texts";
  return "basics";
}

type Issue = { key: string; params?: Record<string, number> };

/** The API's rules for a quest, as issues by field path (`quests.editor.errors.<key>`). */
export function checkQuest(form: QuestForm): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);
  const whole = (value: string, min: number, max: number, required = false): Issue | null => {
    const number = wholeOf(value);
    if (number === null) return required ? { key: "required" } : null;
    return Number.isNaN(number) || number < min || number > max ? { key: "range", params: { min, max } } : null;
  };
  const values = valuesOf(form);

  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  if (form.status === "ACTIVE" && form.audience === "SELECTED_PLAYERS" && form.recipientMemberIds.length === 0) set("recipientMemberIds", { key: "recipientsRequired" });

  if (form.goals.length > GOALS_MAX) set("goals", { key: "tooMany", params: { max: GOALS_MAX } });
  for (const goal of form.goals) set(`goals.${goal.key}.text`, goal.text.trim() ? tooLong(goal.text.trim(), GOAL_TEXT_MAX) : { key: "required" });

  if (form.prerequisites.length > PREREQUISITES_MAX) set("prerequisites", { key: "tooMany", params: { max: PREREQUISITES_MAX } });
  for (const row of form.prerequisites) {
    const at = `prerequisites.${row.key}`;
    if (row.kind === "LEVEL") set(`${at}.level`, whole(row.level, 1, 20, true));
    if (row.kind === "QUEST" || row.kind === "ITEM" || row.kind === "REPUTATION") set(`${at}.asset`, row.assetId ? null : { key: "required" });
    if (row.kind === "REPUTATION") set(`${at}.minPoints`, whole(row.minPoints, -100, 100, true));
    if (row.kind === "OTHER") set(`${at}.text`, row.text.trim() ? tooLong(row.text.trim(), PREREQUISITE_TEXT_MAX) : { key: "required" });
  }

  if (form.items.length > ITEMS_MAX) set("items", { key: "tooMany", params: { max: ITEMS_MAX } });
  for (const item of form.items) set(`items.${item.key}.item`, item.itemAssetId ? null : { key: "required" });

  set("rewards.experience", whole(form.experience, 1, EXPERIENCE_MAX));
  for (const currency of CURRENCIES) set(`rewards.coins.${currency}`, whole(form.coins[currency], 1, COINS_MAX));
  if (form.rewardItems.length > REWARD_ITEMS_MAX) set("rewards.items", { key: "tooMany", params: { max: REWARD_ITEMS_MAX } });
  for (const item of form.rewardItems) {
    set(`rewards.items.${item.key}.item`, item.itemAssetId ? null : { key: "required" });
    set(`rewards.items.${item.key}.quantity`, whole(item.quantity, 1, QUANTITY_MAX, true));
  }
  set("rewards.other", tooLong(values.rewards.other, REWARD_TEXT_MAX));
  if (form.reputation.length > REWARD_REPUTATION_MAX) set("rewards.reputation", { key: "tooMany", params: { max: REWARD_REPUTATION_MAX } });
  for (const entry of form.reputation) {
    const at = `rewards.reputation.${entry.key}`;
    set(`${at}.subject`, entry.subjectAssetId ? null : { key: "required" });
    const points = (value: string) => {
      const issue = whole(value, -100, 100);
      return issue ?? (wholeOf(value) === 0 ? { key: "notZero" } : null);
    };
    set(`${at}.success`, points(entry.success));
    set(`${at}.failure`, points(entry.failure));
    if (!entry.success.trim() && !entry.failure.trim()) set(`${at}.success`, { key: "pointsRequired" });
  }
  if (form.repeatable) set("maxRuns", whole(form.maxRuns, 1, RUNS_MAX));

  set("description", tooLong(values.description, DESCRIPTION_MAX));
  set("gmNotes", tooLong(values.gmNotes, GM_NOTES_MAX));
  return issues;
}

/** The codes the API gives for named content. */
const REFERENCE_CODES = ["REFERENCE_MISSING", "REFERENCE_ARCHIVED"] as const;

/** The value a field path stands for, to tell when it changed (a row's whole value for its fields). */
function valueAt(form: QuestForm, path: string): unknown {
  const [first, second, third] = path.split(".");
  const row = (rows: readonly { key: string }[], key: string | undefined) => rows.find((entry) => entry.key === key);
  if (first === "goals" || first === "prerequisites" || first === "items") return second ? row(form[first], second) : form[first].length;
  if (first === "rewards") {
    if (second === "items") return third ? row(form.rewardItems, third) : form.rewardItems.length;
    if (second === "reputation") return third ? row(form.reputation, third) : form.reputation.length;
    if (second === "coins") return third ? form.coins[third as Currency] : form.coins;
    if (second === "other") return form.rewardOther;
    return form.experience;
  }
  return (form as Record<string, unknown>)[first ?? ""];
}

/** A path of the API (indexes into lists) as a field path of the form (row keys). */
export function formPathOf(path: readonly string[], form: QuestForm): string | null {
  const [first, second, third] = path;
  const rowKey = (rows: readonly { key: string }[], index: string | undefined) => (index === undefined ? undefined : rows[Number(index)]?.key);
  switch (first) {
    case "name":
    case "summary":
    case "giverAssetId":
    case "handInAssetId":
    case "locationAssetId":
    case "description":
    case "gmNotes":
    case "maxRuns":
      return first;
    case "goals": {
      const key = rowKey(form.goals, second);
      return key ? `goals.${key}.text` : "goals";
    }
    case "prerequisites": {
      const row = second === undefined ? undefined : form.prerequisites[Number(second)];
      if (!row) return "prerequisites";
      const field = third === "level" || third === "minPoints" || third === "text" ? third : "asset";
      return `prerequisites.${row.key}.${field}`;
    }
    case "items": {
      const key = rowKey(form.items, second);
      return key ? `items.${key}.item` : "items";
    }
    case "rewards": {
      if (second === "items") {
        const key = rowKey(form.rewardItems, third);
        return key ? `rewards.items.${key}.item` : "rewards.items";
      }
      if (second === "reputation") {
        const key = rowKey(form.reputation, third);
        return key ? `rewards.reputation.${key}.subject` : "rewards.reputation";
      }
      return "rewards.experience";
    }
    default:
      return null;
  }
}

/**
 * The editing of one quest in the drawer: the form (the quest and who sees it, which is its share),
 * the checks before sending and saving (create, or only the changed fields with both versions; then
 * the share is created, changed or ended). State and run change in the quest's view, never here.
 */
export function useQuestEditing(options: {
  campaignId: Ref<string | null>;
  /** The quest being edited; null for a new one (or while it loads). */
  quest: Ref<FullQuest | null>;
  /** Its share; null when only game master and editors see it. */
  share: Ref<ContentShare | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createQuest>) => createQuest(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateQuest>) => updateQuest(...args) });

  const editing = useVersionedForm<QuestForm>({
    stored: () => (options.quest.value ? questFormOf(options.quest.value, options.share.value) : null),
    blank: blankQuestForm,
    key: options.key,
    same,
  });
  const form = editing.form as QuestForm;
  /** Set when the quest was saved but its share could not be changed (the page says so). */
  const shareFailure = ref("");
  /** Messages by field path; a field's message goes once it is changed, the next save checks everything again. */
  const errors = reactive<Record<string, string>>({});
  /** The value each marked field had when it was marked. */
  const markedValues = new Map<string, string>();
  const mark = (path: string, message: string) => {
    errors[path] = message;
    markedValues.set(path, JSON.stringify(valueAt(form, path)));
  };

  watch(
    () => JSON.stringify(form),
    () => {
      for (const [path, value] of markedValues) {
        if (JSON.stringify(valueAt(form, path)) === value) continue;
        delete errors[path];
        markedValues.delete(path);
      }
    },
  );

  function clearErrors(): void {
    for (const path of Object.keys(errors)) delete errors[path];
    markedValues.clear();
  }

  function reset(): void {
    editing.discard();
    clearErrors();
  }

  function check(): boolean {
    clearErrors();
    for (const [path, issue] of checkQuest(form)) {
      // i18n-dynamic: quests.editor.errors.*
      mark(path, t(`quests.editor.errors.${issue.key}` as never, issue.params ?? {}));
    }
    return Object.keys(errors).length === 0;
  }

  /** Marks the fields the API names (named content, items), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    const details = error.details as { issues?: unknown } | unknown[] | null | undefined;
    const issues = Array.isArray(details) ? details : Array.isArray((details as { issues?: unknown })?.issues) ? (details as { issues: unknown[] }).issues : [];
    let named = false;
    for (const issue of issues as Array<{ path?: unknown; instancePath?: unknown; code?: unknown }>) {
      const path =
        typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
      const field = formPathOf(path, form);
      if (!field || errors[field]) continue;
      const code = typeof issue.code === "string" ? issue.code : "";
      // i18n-dynamic: quests.editor.errors.*
      mark(field, (REFERENCE_CODES as readonly string[]).includes(code) ? t(`quests.editor.errors.${code}` as never) : t("quests.editor.errors.rule"));
      named = true;
    }
    if (named) return t("quests.editor.errors.refused");
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored quest, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullQuest | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    shareFailure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.quest.value;
    const share = options.share.value;
    const changes = current ? changesOf(form, editing.base()) : null;

    const stored = await editing.submit(
      async () => {
        let quest: FullQuest;
        if (!current) {
          quest = (await createMutation.mutateAsync([campaignId, createBodyOf(form)])) as FullQuest;
        } else if (changes && Object.keys(changes).length > 0) {
          quest = (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateQuestBody,
          ])) as unknown as FullQuest;
        } else {
          quest = current;
        }
        // The quest is stored now: a refused share must not send it again (a new quest would be
        // created twice), so it is reported on its own and can be set again in the editor.
        try {
          await syncSavedContentShare(campaignId, quest.assetId, {
            wasActive: current?.status === "ACTIVE",
            active: quest.status === "ACTIVE",
            share,
            wanted: shareAudienceOf(form.audience, form.recipientMemberIds),
          });
        } catch (error) {
          shareFailure.value = t(errorMessageKey(error));
        }
        return quest;
      },
      {
        messageOf,
        reload: async () => {
          await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") });
          if (current) await queryClient.invalidateQueries({ queryKey: editableQuestQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableQuestQuery(campaignId, stored.id).queryKey, stored);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "quests") }),
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") }),
    ]);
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
    shareFailure,
    reset,
    save,
  };
}

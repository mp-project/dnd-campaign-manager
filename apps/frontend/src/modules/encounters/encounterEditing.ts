import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { isQuantity, quantityOf } from "@/core/rules/quantity";
import { ABILITIES, CURRENCIES, SKILLS } from "@/core/rules/vocabulary";
import { freeKey } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { type ContentAudience, type ContentShare, shareAudienceOf, syncSavedContentShare } from "@/modules/content-shares/api";
import { isMusicField, musicIssueKey } from "@/modules/audio/musicFields";

import {
  createEncounter,
  type CreateEncounterBody,
  type EncounterAlignment,
  type EncounterDifficultyLevel,
  type EncounterSide,
  type EncounterTrigger,
  type EncounterType,
  type FullEncounter,
  updateEncounter,
  type UpdateEncounterBody,
} from "./api";
import { editableEncounterQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const DESCRIPTION_MAX = 50_000;
const GM_NOTES_MAX = 20_000;
const TRIGGER_TEXT_MAX = 500;
const PHASES_MAX = 30;
const PHASE_NAME_MAX = 120;
const PHASE_TEXT_MAX = 5_000;
const CHALLENGES_MAX = 30;
const CHALLENGE_NAME_MAX = 120;
const CHALLENGE_NOTE_MAX = 1_000;
const MONSTERS_MAX = 30;
const MONSTER_COUNT_MAX = 100;
const NPCS_MAX = 30;
const REWARD_ITEMS_MAX = 30;
const REWARD_REPUTATION_MAX = 20;
const REWARD_TEXT_MAX = 500;
const EXPERIENCE_MAX = 10_000_000;
const PARTY_SIZE_MAX = 10;

type Currency = (typeof CURRENCIES)[number];
type Ability = (typeof ABILITIES)[number];
type Skill = (typeof SKILLS)[number];

type MonsterRow = { key: string; monsterAssetId: string | null; count: string };
type NpcRow = { key: string; npcAssetId: string | null; side: EncounterSide };
type PhaseRow = { key: string; name: string; text: string };
/** A check: ability and/or skill against a difficulty class, or only a note ("" for none). */
export type ChallengeRow = { key: string; name: string; ability: Ability | ""; skill: Skill | ""; dc: string; note: string };
type RewardItemRow = { key: string; itemAssetId: string | null; quantity: string };
type ReputationRow = { key: string; subjectAssetId: string | null; victory: string; defeat: string };
/** The battle map's grid as the planner edits it: offsets in percent of a cell (the API takes fractions). */
export type GridForm = {
  cellsAcross: number;
  offsetX: number;
  offsetY: number;
  showGrid: boolean;
  color: "LIGHT" | "DARK";
  opacity: number;
};

export type EncounterForm = {
  name: string;
  type: EncounterType;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  /** Who sees the encounter: game master and editors only, every player, or the chosen players (its share). */
  audience: ContentAudience;
  recipientMemberIds: string[];
  locationAssetId: string | null;
  /** "" for none. */
  triggerTiming: EncounterTrigger | "";
  triggerText: string;
  /** Music at the table: the playlist and the sounds at hand (their assets). */
  playlistAssetId: string | null;
  soundAssetIds: string[];
  opposingAlignment: EncounterAlignment | "";
  monsters: MonsterRow[];
  npcs: NpcRow[];
  /** Planned for its own group instead of the campaign's. */
  ownParty: boolean;
  partySize: string;
  partyLevel: string;
  /** "" for the computed difficulty. */
  difficultyOverride: EncounterDifficultyLevel | "";
  phases: PhaseRow[];
  challenges: ChallengeRow[];
  /** Experience of the monsters, or the typed `experience`. */
  experienceFromMonsters: boolean;
  experience: string;
  /** Numbers or dice typed as text; empty for none. */
  coins: Record<Currency, string>;
  rewardItems: RewardItemRow[];
  rewardOther: string;
  reputation: ReputationRow[];
  description: string;
  gmNotes: string;
  /** Whether a grid lies over the battle map's picture (`grid` its values; kept while switched off). */
  hasGrid: boolean;
  grid: GridForm;
};

/** The grid a battle map starts with: medium cells, light lines, shown. */
export function blankGrid(): GridForm {
  return { cellsAcross: 24, offsetX: 0, offsetY: 0, showGrid: true, color: "LIGHT", opacity: 40 };
}

const noCoins = (): Record<Currency, string> => Object.fromEntries(CURRENCIES.map((currency) => [currency, ""])) as Record<Currency, string>;
const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export function blankPhase(rows: readonly { key: string }[]): PhaseRow {
  return { key: freeKey("phase", rows), name: "", text: "" };
}

export function blankChallenge(rows: readonly { key: string }[]): ChallengeRow {
  return { key: freeKey("check", rows), name: "", ability: "", skill: "", dc: "", note: "" };
}

export function encounterFormOf(encounter: FullEncounter, share: ContentShare | null): EncounterForm {
  const coins = noCoins();
  for (const entry of encounter.rewards.coins) coins[entry.currency] = entry.amount;
  return {
    name: encounter.name,
    type: encounter.type,
    summary: encounter.summary ?? "",
    status: encounter.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    audience: share ? share.audience : "GM",
    recipientMemberIds: share ? [...share.recipientMemberIds] : [],
    locationAssetId: encounter.locationAssetId,
    triggerTiming: encounter.triggerTiming ?? "",
    triggerText: encounter.triggerText ?? "",
    playlistAssetId: encounter.playlistAssetId,
    soundAssetIds: [...encounter.soundAssetIds],
    opposingAlignment: encounter.opposingAlignment ?? "",
    monsters: encounter.monsters.map((entry, index) => ({ key: `m_${index + 1}`, monsterAssetId: entry.monsterAssetId, count: String(entry.count) })),
    npcs: encounter.npcs.map((entry, index) => ({ key: `n_${index + 1}`, npcAssetId: entry.npcAssetId, side: entry.side })),
    ownParty: encounter.partySize !== null,
    partySize: text(encounter.partySize),
    partyLevel: text(encounter.partyLevel),
    difficultyOverride: encounter.difficultyOverride ?? "",
    phases: encounter.phases.map((phase) => ({ ...phase })),
    challenges: encounter.challenges.map((challenge) => ({
      key: challenge.key,
      name: challenge.name,
      ability: (challenge.ability ?? "") as ChallengeRow["ability"],
      skill: (challenge.skill ?? "") as ChallengeRow["skill"],
      dc: text(challenge.dc),
      note: challenge.note ?? "",
    })),
    experienceFromMonsters: encounter.rewards.experienceFromMonsters,
    experience: text(encounter.rewards.experience),
    coins,
    rewardItems: encounter.rewards.items.map((item, index) => ({ key: `r_${index + 1}`, itemAssetId: item.itemAssetId, quantity: item.quantity })),
    rewardOther: encounter.rewards.other ?? "",
    reputation: encounter.rewards.reputation.map((entry, index) => ({
      key: `rep_${index + 1}`,
      subjectAssetId: entry.subjectAssetId,
      victory: text(entry.victory),
      defeat: text(entry.defeat),
    })),
    description: encounter.description,
    gmNotes: encounter.gmNotes ?? "",
    hasGrid: encounter.battlemap !== null,
    grid: encounter.battlemap
      ? {
          cellsAcross: encounter.battlemap.cellsAcross,
          offsetX: Math.round(encounter.battlemap.offsetX * 100),
          offsetY: Math.round(encounter.battlemap.offsetY * 100),
          showGrid: encounter.battlemap.showGrid,
          color: encounter.battlemap.color,
          opacity: encounter.battlemap.opacity,
        }
      : blankGrid(),
  };
}

/** A new encounter: a fight only the game master sees, for the campaign's group. */
export function blankEncounterForm(): EncounterForm {
  return {
    name: "",
    type: "COMBAT",
    summary: "",
    status: "ACTIVE",
    audience: "GM",
    recipientMemberIds: [],
    locationAssetId: null,
    triggerTiming: "",
    triggerText: "",
    playlistAssetId: null,
    soundAssetIds: [],
    opposingAlignment: "",
    monsters: [],
    npcs: [],
    ownParty: false,
    partySize: "",
    partyLevel: "",
    difficultyOverride: "",
    phases: [],
    challenges: [],
    experienceFromMonsters: true,
    experience: "",
    coins: noCoins(),
    rewardItems: [],
    rewardOther: "",
    reputation: [],
    description: "",
    gmNotes: "",
    hasGrid: false,
    grid: blankGrid(),
  };
}

const trimmed = (value: string) => value.trim() || null;
/** A whole number typed as text: null when empty, NaN when it is none (refused by `checkEncounter`). */
function wholeOf(value: string): number | null {
  const typed = value.trim().replace("−", "-").replace(/^\+/, "");
  if (!typed) return null;
  return /^-?\d+$/.test(typed) ? Number(typed) : Number.NaN;
}

/** The grid as the API takes it (offsets as fractions of a cell). */
export function battlemapOf(grid: GridForm) {
  return { ...grid, offsetX: grid.offsetX / 100, offsetY: grid.offsetY / 100 };
}

/** The encounter's values as the API takes them (without the share, which has its own route). */
function valuesOf(form: EncounterForm) {
  return {
    name: form.name.trim(),
    type: form.type,
    summary: trimmed(form.summary),
    status: form.status,
    locationAssetId: form.locationAssetId,
    triggerTiming: form.triggerTiming || null,
    // Without a timing the text still says when; it stays.
    triggerText: trimmed(form.triggerText),
    playlistAssetId: form.playlistAssetId,
    soundAssetIds: [...form.soundAssetIds],
    opposingAlignment: form.opposingAlignment || null,
    monsters: form.monsters.map((row) => ({ monsterAssetId: row.monsterAssetId ?? "", count: wholeOf(row.count) ?? Number.NaN })),
    npcs: form.npcs.map((row) => ({ npcAssetId: row.npcAssetId ?? "", side: row.side })),
    // The group is named whole or not at all.
    partySize: form.ownParty ? wholeOf(form.partySize) : null,
    partyLevel: form.ownParty ? wholeOf(form.partyLevel) : null,
    difficultyOverride: form.difficultyOverride || null,
    phases: form.phases.map((phase) => ({ key: phase.key, name: phase.name.trim(), text: phase.text.trim() })),
    challenges: form.challenges.map((challenge) => ({
      key: challenge.key,
      name: challenge.name.trim(),
      ability: challenge.ability || null,
      skill: challenge.skill || null,
      dc: wholeOf(challenge.dc),
      note: trimmed(challenge.note),
    })),
    rewards: {
      experienceFromMonsters: form.experienceFromMonsters,
      // Only an own value is stored; from the monsters it is computed.
      experience: form.experienceFromMonsters ? null : wholeOf(form.experience),
      coins: CURRENCIES.flatMap((currency) => (form.coins[currency].trim() ? [{ currency, amount: quantityOf(form.coins[currency]) }] : [])),
      items: form.rewardItems.map((item) => ({ itemAssetId: item.itemAssetId ?? "", quantity: quantityOf(item.quantity) || "1" })),
      other: trimmed(form.rewardOther),
      reputation: form.reputation.map((entry) => ({
        subjectAssetId: entry.subjectAssetId ?? "",
        victory: wholeOf(entry.victory),
        defeat: wholeOf(entry.defeat),
      })),
    },
    description: form.description,
    gmNotes: trimmed(form.gmNotes),
    battlemap: form.hasGrid ? battlemapOf(form.grid) : null,
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request: empty optional values left out. */
export function createBodyOf(form: EncounterForm): CreateEncounterBody {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null)) as CreateEncounterBody;
}

/** The fields an update sends: those whose value differs from what the form started from; the group always whole. */
export function changesOf(form: EncounterForm, base: EncounterForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changes: Partial<Values> = Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
  if ("partySize" in changes || "partyLevel" in changes) {
    changes.partySize = next.partySize;
    changes.partyLevel = next.partyLevel;
  }
  return changes;
}

export type EncounterSection = "basics" | "visibility" | "setting" | "opponents" | "persons" | "course" | "battlemap" | "rewards" | "music" | "texts";
/** The section of a field path (`monsters.<key>.count`, `rewards.reputation.<key>.subject` …). */
export function sectionOf(path: string): EncounterSection {
  const [first] = path.split(".");
  if (first === "recipientMemberIds") return "visibility";
  if (first === "locationAssetId" || first === "triggerTiming" || first === "triggerText" || first === "opposingAlignment") return "setting";
  if (first === "monsters" || first === "partySize" || first === "partyLevel" || first === "difficultyOverride") return "opponents";
  if (first === "npcs") return "persons";
  if (first === "phases" || first === "challenges") return "course";
  if (first === "battlemap") return "battlemap";
  if (first === "rewards") return "rewards";
  if (first === "playlistAssetId" || first === "soundAssetIds") return "music";
  if (first === "description" || first === "gmNotes") return "texts";
  return "basics";
}

type Issue = { key: string; params?: Record<string, number> };

/** The API's rules for an encounter, as issues by field path (`encounters.editor.errors.<key>`). */
export function checkEncounter(form: EncounterForm): Map<string, Issue> {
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
  const tooMany = (rows: readonly unknown[], max: number): Issue | null => (rows.length > max ? { key: "tooMany", params: { max } } : null);
  const quantity = (value: string): Issue | null => (value.trim() && !isQuantity(value) ? { key: "quantity" } : null);
  const values = valuesOf(form);

  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  if (form.status === "ACTIVE" && form.audience === "SELECTED_PLAYERS" && form.recipientMemberIds.length === 0) set("recipientMemberIds", { key: "recipientsRequired" });
  set("triggerText", tooLong(values.triggerText, TRIGGER_TEXT_MAX));

  set("monsters", tooMany(form.monsters, MONSTERS_MAX));
  for (const row of form.monsters) {
    set(`monsters.${row.key}.monster`, row.monsterAssetId ? null : { key: "required" });
    set(`monsters.${row.key}.count`, whole(row.count, 1, MONSTER_COUNT_MAX, true));
  }
  if (form.ownParty) {
    set("partySize", whole(form.partySize, 1, PARTY_SIZE_MAX, true));
    set("partyLevel", whole(form.partyLevel, 1, 20, true));
  }

  set("npcs", tooMany(form.npcs, NPCS_MAX));
  for (const row of form.npcs) set(`npcs.${row.key}.npc`, row.npcAssetId ? null : { key: "required" });

  set("phases", tooMany(form.phases, PHASES_MAX));
  for (const phase of form.phases) {
    const name = phase.name.trim();
    set(`phases.${phase.key}.name`, name ? tooLong(name, PHASE_NAME_MAX) : { key: "required" });
    set(`phases.${phase.key}.text`, tooLong(phase.text.trim(), PHASE_TEXT_MAX));
  }
  set("challenges", tooMany(form.challenges, CHALLENGES_MAX));
  for (const challenge of form.challenges) {
    const name = challenge.name.trim();
    set(`challenges.${challenge.key}.name`, name ? tooLong(name, CHALLENGE_NAME_MAX) : { key: "required" });
    set(`challenges.${challenge.key}.dc`, whole(challenge.dc, 1, 40));
    set(`challenges.${challenge.key}.note`, tooLong(challenge.note.trim(), CHALLENGE_NOTE_MAX));
  }

  if (!form.experienceFromMonsters) set("rewards.experience", whole(form.experience, 1, EXPERIENCE_MAX));
  for (const currency of CURRENCIES) set(`rewards.coins.${currency}`, quantity(form.coins[currency]));
  set("rewards.items", tooMany(form.rewardItems, REWARD_ITEMS_MAX));
  for (const item of form.rewardItems) {
    set(`rewards.items.${item.key}.item`, item.itemAssetId ? null : { key: "required" });
    set(`rewards.items.${item.key}.quantity`, quantity(item.quantity));
  }
  set("rewards.other", tooLong(values.rewards.other, REWARD_TEXT_MAX));
  set("rewards.reputation", tooMany(form.reputation, REWARD_REPUTATION_MAX));
  for (const entry of form.reputation) {
    const at = `rewards.reputation.${entry.key}`;
    set(`${at}.subject`, entry.subjectAssetId ? null : { key: "required" });
    const points = (value: string) => {
      const issue = whole(value, -100, 100);
      return issue ?? (wholeOf(value) === 0 ? { key: "notZero" } : null);
    };
    set(`${at}.victory`, points(entry.victory));
    set(`${at}.defeat`, points(entry.defeat));
    if (!entry.victory.trim() && !entry.defeat.trim()) set(`${at}.victory`, { key: "pointsRequired" });
  }

  set("description", tooLong(values.description, DESCRIPTION_MAX));
  set("gmNotes", tooLong(values.gmNotes, GM_NOTES_MAX));
  return issues;
}

/** The codes the API gives for named content. */
const REFERENCE_CODES = ["REFERENCE_MISSING", "REFERENCE_ARCHIVED"] as const;

/** The value a field path stands for, to tell when it changed (a row's whole value for its fields). */
function valueAt(form: EncounterForm, path: string): unknown {
  const [first, second, third] = path.split(".");
  const row = (rows: readonly { key: string }[], key: string | undefined) => rows.find((entry) => entry.key === key);
  if (first === "monsters" || first === "npcs" || first === "phases" || first === "challenges") return second ? row(form[first], second) : form[first].length;
  if (first === "rewards") {
    if (second === "items") return third ? row(form.rewardItems, third) : form.rewardItems.length;
    if (second === "reputation") return third ? row(form.reputation, third) : form.reputation.length;
    if (second === "coins") return third ? form.coins[third as Currency] : form.coins;
    if (second === "other") return form.rewardOther;
    return [form.experienceFromMonsters, form.experience];
  }
  if (first === "partySize" || first === "partyLevel") return [form.ownParty, form.partySize, form.partyLevel];
  if (first === "battlemap") return [form.hasGrid, form.grid];
  return (form as Record<string, unknown>)[first ?? ""];
}

/** A path of the API (indexes into lists) as a field path of the form (row keys). */
export function formPathOf(path: readonly string[], form: EncounterForm): string | null {
  const [first, second, third, fourth] = path;
  const rowKey = (rows: readonly { key: string }[], index: string | undefined) => (index === undefined ? undefined : rows[Number(index)]?.key);
  switch (first) {
    case "name":
    case "summary":
    case "locationAssetId":
    case "triggerText":
    case "partySize":
    case "partyLevel":
    case "description":
    case "gmNotes":
    case "battlemap":
    case "playlistAssetId":
    case "soundAssetIds":
      return first;
    case "monsters": {
      const key = rowKey(form.monsters, second);
      return key ? `monsters.${key}.${third === "count" ? "count" : "monster"}` : "monsters";
    }
    case "npcs": {
      const key = rowKey(form.npcs, second);
      return key ? `npcs.${key}.npc` : "npcs";
    }
    case "phases": {
      const key = rowKey(form.phases, second);
      return key ? `phases.${key}.${third === "text" ? "text" : "name"}` : "phases";
    }
    case "challenges": {
      const key = rowKey(form.challenges, second);
      return key ? `challenges.${key}.${third === "dc" || third === "note" ? third : "name"}` : "challenges";
    }
    case "rewards": {
      if (second === "items") {
        const key = rowKey(form.rewardItems, third);
        return key ? `rewards.items.${key}.${fourth === "quantity" ? "quantity" : "item"}` : "rewards.items";
      }
      if (second === "reputation") {
        const key = rowKey(form.reputation, third);
        return key ? `rewards.reputation.${key}.subject` : "rewards.reputation";
      }
      if (second === "coins") {
        // Only the filled currencies are sent, in this order.
        const currency = CURRENCIES.filter((entry) => form.coins[entry].trim())[Number(third)];
        return currency ? `rewards.coins.${currency}` : null;
      }
      if (second === "other") return "rewards.other";
      return "rewards.experience";
    }
    default:
      return null;
  }
}

/**
 * The editing of one encounter in the drawer: the form (the encounter and who sees it, which is its
 * share), the checks before sending and saving (create, or only the changed fields with both
 * versions; then the share is created, changed or ended). State and outcome change in the
 * encounter's view, never here; the battle map's picture is saved at once by its picker.
 */
export function useEncounterEditing(options: {
  campaignId: Ref<string | null>;
  /** The encounter being edited; null for a new one (or while it loads). */
  encounter: Ref<FullEncounter | null>;
  /** Its share; null when only game master and editors see it. */
  share: Ref<ContentShare | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createEncounter>) => createEncounter(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateEncounter>) => updateEncounter(...args) });

  const editing = useVersionedForm<EncounterForm>({
    stored: () => (options.encounter.value ? encounterFormOf(options.encounter.value, options.share.value) : null),
    blank: blankEncounterForm,
    key: options.key,
    same,
  });
  const form = editing.form as EncounterForm;
  /** Set when the encounter was saved but its share could not be changed (the page says so). */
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
    for (const [path, issue] of checkEncounter(form)) {
      // i18n-dynamic: encounters.editor.errors.*
      mark(path, t(`encounters.editor.errors.${issue.key}` as never, issue.params ?? {}));
    }
    return Object.keys(errors).length === 0;
  }

  /** Marks the fields the API names (named content, items of the reward), else says it in general. */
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
      // i18n-dynamic: encounters.editor.errors.*
      mark(
        field,
        isMusicField(field)
          ? t(musicIssueKey(code))
          : (REFERENCE_CODES as readonly string[]).includes(code)
            ? t(`encounters.editor.errors.${code}` as never)
            : t("encounters.editor.errors.rule"),
      );
      named = true;
    }
    if (named) return t("encounters.editor.errors.refused");
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored encounter, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullEncounter | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    shareFailure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.encounter.value;
    const share = options.share.value;
    const changes = current ? changesOf(form, editing.base()) : null;

    const stored = await editing.submit(
      async () => {
        let encounter: FullEncounter;
        if (!current) {
          encounter = (await createMutation.mutateAsync([campaignId, createBodyOf(form)])) as FullEncounter;
        } else if (changes && Object.keys(changes).length > 0) {
          encounter = (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateEncounterBody,
          ])) as unknown as FullEncounter;
        } else {
          encounter = current;
        }
        // The encounter is stored now: a refused share must not send it again (a new encounter would
        // be created twice), so it is reported on its own and can be set again in the editor.
        try {
          await syncSavedContentShare(campaignId, encounter.assetId, {
            wasActive: current?.status === "ACTIVE",
            active: encounter.status === "ACTIVE",
            share,
            wanted: shareAudienceOf(form.audience, form.recipientMemberIds),
          });
        } catch (error) {
          shareFailure.value = t(errorMessageKey(error));
        }
        return encounter;
      },
      {
        messageOf,
        reload: async () => {
          await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") });
          if (current) await queryClient.invalidateQueries({ queryKey: editableEncounterQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableEncounterQuery(campaignId, stored.id).queryKey, stored);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "encounters") }),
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

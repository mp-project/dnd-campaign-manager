import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, type Ref, ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { CHALLENGE_RATINGS, type ChallengeRatingCode, CURRENCIES } from "@/core/rules/vocabulary";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { STAT_BLOCK_PARTS } from "@/modules/actors/model";
import {
  blankStatBlockForm,
  changedStatBlockParts,
  checkStatBlock,
  liveDerived,
  type StatBlockForm,
  statBlockFormOf,
  statBlockPathOf,
  statBlockValuesOf,
} from "@/modules/actors/statBlockEditing";
import { type ContentAudience, type ContentShare, shareAudienceOf, syncSavedContentShare } from "@/modules/content-shares/api";

import {
  createMonster,
  type CreateMonsterBody,
  type FullMonster,
  type MonsterHabitat,
  type MonsterKnowledge,
  type RevealedSection,
  updateMonster,
  type UpdateMonsterBody,
} from "./api";
import { editableMonsterQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const EPITHET_MAX = 160;
const DESCRIPTION_MAX = 20_000;
const GM_NOTES_MAX = 20_000;
const EXPERIENCE_MAX = 1_000_000;
const LOOT_MAX = 30;
/** A number or dice, optionally multiplied and with a bonus: `3`, `2d6`, `4d6 x 10`, `1d4 + 1` (as the API takes it). */
const QUANTITY = /^(?:\d{1,5}|\d{1,2}d(?:4|6|8|10|12|20|100)(?:\s*[x*]\s*\d{1,5})?(?:\s*[+-]\s*\d{1,5})?)$/;

type Currency = (typeof CURRENCIES)[number];
type LootRow = { key: string; itemAssetId: string | null; quantity: string; chance: string };

export type MonsterForm = StatBlockForm & {
  name: string;
  epithet: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  /** Who sees the monster: game master and editors only, every player, or the chosen players (its share). */
  audience: ContentAudience;
  recipientMemberIds: string[];
  challengeRating: ChallengeRatingCode;
  /** Replaces the experience of the challenge rating; empty for that one. */
  experiencePoints: string;
  habitats: MonsterHabitat[];
  knowledge: MonsterKnowledge;
  revealedSections: RevealedSection[];
  description: string;
  gmNotes: string;
  loot: { items: LootRow[]; coins: Record<Currency, string> };
};

/** The monster's own fields of the form (the rest is its stat block). */
const MONSTER_FIELDS = [
  "name",
  "epithet",
  "summary",
  "status",
  "challengeRating",
  "experiencePoints",
  "habitats",
  "knowledge",
  "revealedSections",
  "description",
  "gmNotes",
  "loot",
] as const;

export function monsterFormOf(monster: FullMonster, share: ContentShare | null): MonsterForm {
  const coin = (currency: Currency) => monster.loot.coins.find((entry) => entry.currency === currency)?.amount ?? "";
  return {
    ...statBlockFormOf(monster.statBlock),
    name: monster.name,
    epithet: monster.epithet ?? "",
    summary: monster.summary ?? "",
    status: monster.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    audience: share ? share.audience : "GM",
    recipientMemberIds: share ? [...share.recipientMemberIds] : [],
    challengeRating: monster.challengeRating as ChallengeRatingCode,
    experiencePoints: monster.experiencePoints === null ? "" : String(monster.experiencePoints),
    habitats: [...monster.habitats],
    knowledge: monster.knowledge,
    revealedSections: [...monster.revealedSections],
    description: monster.description,
    gmNotes: monster.gmNotes ?? "",
    loot: {
      items: monster.loot.items.map((item, index) => ({
        key: `loot-${index + 1}`,
        itemAssetId: item.itemAssetId,
        quantity: item.quantity,
        chance: String(item.chance),
      })),
      coins: Object.fromEntries(CURRENCIES.map((currency) => [currency, coin(currency)])) as Record<Currency, string>,
    },
  };
}

/** A new monster: only the game master sees it (`audience` GM), with the stat block of a new actor. */
export function blankMonsterForm(): MonsterForm {
  return {
    ...blankStatBlockForm(),
    name: "",
    epithet: "",
    summary: "",
    status: "ACTIVE",
    audience: "GM",
    recipientMemberIds: [],
    challengeRating: "1",
    experiencePoints: "",
    habitats: [],
    knowledge: "APPEARANCE",
    revealedSections: [],
    description: "",
    gmNotes: "",
    loot: { items: [], coins: Object.fromEntries(CURRENCIES.map((currency) => [currency, ""])) as Record<Currency, string> },
  };
}

const trimmed = (value: string) => value.trim() || null;
/** Dice as the API takes them: `W` (German) becomes `d`, `×` becomes `x`. */
const quantityOf = (value: string) => value.trim().replace(/[wW]/g, "d").replace("×", "x");

/** A whole number, null when empty, NaN for anything else. */
function wholeOf(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

/** The monster's own values as the API takes them (without the share and the stat block). */
function valuesOf(form: MonsterForm) {
  return {
    name: form.name.trim(),
    epithet: trimmed(form.epithet),
    summary: trimmed(form.summary),
    status: form.status,
    challengeRating: form.challengeRating,
    experiencePoints: wholeOf(form.experiencePoints),
    habitats: [...form.habitats],
    knowledge: form.knowledge,
    revealedSections: [...form.revealedSections],
    description: form.description,
    gmNotes: trimmed(form.gmNotes),
    loot: {
      items: form.loot.items
        .filter((row) => row.itemAssetId)
        .map((row) => ({
          itemAssetId: row.itemAssetId as string,
          quantity: quantityOf(row.quantity) || "1",
          chance: wholeOf(row.chance) ?? 100,
        })),
      coins: CURRENCIES.filter((currency) => form.loot.coins[currency].trim()).map((currency) => ({
        currency,
        amount: quantityOf(form.loot.coins[currency]),
      })),
    },
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request: empty optional values left out, the whole stat block. */
export function createBodyOf(form: MonsterForm): CreateMonsterBody {
  const values = Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
  return { ...values, statBlock: statBlockValuesOf(form) } as CreateMonsterBody;
}

/** What an update sends: the monster's fields that changed, and the stat block's changed parts (each whole). */
export function changesOf(form: MonsterForm, base: MonsterForm): { fields: Partial<Values>; statBlock: ReturnType<typeof changedStatBlockParts> } {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return {
    fields: Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))),
    statBlock: changedStatBlockParts(form, base),
  };
}

/** The editor's sections; every field path belongs to one. */
export type MonsterSection = "basics" | "visibility" | "statBlock" | "details" | "traits" | "loot" | "texts";

/** The section that shows a field (`name`, `loot.<key>`, `abilities.str.score`, `traits.<key>.name` …). */
export function sectionOfPath(path: string): MonsterSection {
  const first = path.split(".")[0] ?? "";
  if (first === "recipientMemberIds") return "visibility";
  if (first === "loot") return "loot";
  if (first === "description" || first === "gmNotes") return "texts";
  if (first === "traits") return "traits";
  if (["skills", "speeds", "senses", "languages", "defenses"].includes(first)) return "details";
  if (["size", "creatureType", "creatureSubtype", "alignment", "abilities", "combat"].includes(first)) return "statBlock";
  return "basics";
}

type Issue = { key: string; params?: Record<string, number> };

/** The API's rules for a monster, as issues by field path (`monsters.editor.errors.<key>`, stat block ones `actors.editor.errors.<key>`). */
export function checkMonster(form: MonsterForm): Map<string, Issue & { namespace: "monsters" | "actors" }> {
  const issues = new Map<string, Issue & { namespace: "monsters" | "actors" }>();
  const values = valuesOf(form);
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, { ...issue, namespace: "monsters" });
  };
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);

  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  set("epithet", tooLong(values.epithet, EPITHET_MAX));
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  if (form.status === "ACTIVE" && form.audience === "SELECTED_PLAYERS" && form.recipientMemberIds.length === 0) {
    set("recipientMemberIds", { key: "recipientsRequired" });
  }
  const experience = values.experiencePoints;
  if (experience !== null && (Number.isNaN(experience) || experience > EXPERIENCE_MAX)) set("experiencePoints", { key: "experience" });
  set("description", tooLong(values.description, DESCRIPTION_MAX));
  set("gmNotes", tooLong(values.gmNotes, GM_NOTES_MAX));

  if (form.loot.items.length > LOOT_MAX) set("loot.items", { key: "tooManyItems", params: { max: LOOT_MAX } });
  const seen = new Set<string>();
  for (const row of form.loot.items) {
    if (!row.itemAssetId) set(`loot.${row.key}.item`, { key: "itemRequired" });
    else if (seen.has(row.itemAssetId)) set(`loot.${row.key}.item`, { key: "itemTwice" });
    else seen.add(row.itemAssetId);
    if (row.quantity.trim() && !QUANTITY.test(quantityOf(row.quantity))) set(`loot.${row.key}.quantity`, { key: "quantity" });
    const chance = wholeOf(row.chance);
    if (chance !== null && (Number.isNaN(chance) || chance < 1 || chance > 100)) set(`loot.${row.key}.chance`, { key: "chance" });
  }
  for (const currency of CURRENCIES) {
    const amount = form.loot.coins[currency];
    if (amount.trim() && !QUANTITY.test(quantityOf(amount))) set(`loot.coins.${currency}`, { key: "quantity" });
  }

  for (const [path, issue] of checkStatBlock(form)) {
    if (!issues.has(path)) issues.set(path, { ...issue, namespace: "actors" });
  }
  return issues;
}

/** The proficiency bonus and experience of a challenge rating. */
export function challengeOf(rating: ChallengeRatingCode) {
  return CHALLENGE_RATINGS[rating];
}

/**
 * The editing of one monster in the drawer: the form (the monster, who sees it, its stat block),
 * the checks before sending, the values the stat block shows while typing, and saving (create, or
 * only the changed fields and stat block parts with all three versions; then the share).
 */
export function useMonsterEditing(options: {
  campaignId: Ref<string | null>;
  /** The monster being edited; null for a new one (or while it loads). */
  monster: Ref<FullMonster | null>;
  /** Its share; null when only game master and editors see it. */
  share: Ref<ContentShare | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createMonster>) => createMonster(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateMonster>) => updateMonster(...args) });

  const editing = useVersionedForm<MonsterForm>({
    stored: () => (options.monster.value ? monsterFormOf(options.monster.value, options.share.value) : null),
    blank: blankMonsterForm,
    key: options.key,
    same,
  });
  const form = editing.form as MonsterForm;
  /** Set when the monster was saved but its share could not be changed (the page says so). */
  const shareFailure = ref("");
  /** Issues by field path. */
  const errors = reactive<Record<string, string>>({});
  const derived = computed(() => liveDerived(form, challengeOf(form.challengeRating).proficiencyBonus));

  // A changed part drops its marks; the next save checks everything again.
  for (const field of [...MONSTER_FIELDS, ...STAT_BLOCK_PARTS, "recipientMemberIds"] as const) {
    watch(() => form[field], () => {
      for (const path of Object.keys(errors)) {
        if (path === field || path.startsWith(`${field}.`)) delete errors[path];
      }
    }, { deep: true });
  }

  function clearErrors(): void {
    for (const path of Object.keys(errors)) delete errors[path];
  }

  function reset(): void {
    editing.discard();
    clearErrors();
  }

  function check(): boolean {
    clearErrors();
    for (const [path, issue] of checkMonster(form)) {
      // i18n-dynamic: monsters.editor.errors.*, actors.editor.errors.*
      errors[path] = t(`${issue.namespace}.editor.errors.${issue.key}` as never, issue.params ?? {});
    }
    return Object.keys(errors).length === 0;
  }

  /** The path of a field the API names, in the form's terms (rows by their key). */
  function pathOf(apiPath: readonly string[]): string | null {
    const [first, ...rest] = apiPath;
    if (!first) return null;
    if (first === "loot" && rest[0] === "items") {
      const row = form.loot.items.filter((entry) => entry.itemAssetId)[Number(rest[1])];
      return row ? `loot.${row.key}.item` : "loot.items";
    }
    if (first === "statBlock") return statBlockPathOf(rest, form);
    return first;
  }

  /** Marks the fields the API names (items of the loot the campaign may not use …), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    const details = error.details as { issues?: unknown } | unknown[] | null | undefined;
    const issues = Array.isArray(details) ? details : Array.isArray((details as { issues?: unknown })?.issues) ? (details as { issues: unknown[] }).issues : [];
    let named = false;
    for (const issue of issues as Array<{ path?: unknown; instancePath?: unknown }>) {
      const apiPath =
        typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
      const path = pathOf(apiPath);
      if (!path || errors[path]) continue;
      errors[path] = path.startsWith("loot.") ? t("monsters.editor.errors.itemUnavailable") : t("monsters.editor.errors.rule");
      named = true;
    }
    if (named) return t("monsters.editor.errors.refused");
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored monster, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullMonster | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    shareFailure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.monster.value;
    const share = options.share.value;
    const changes = current ? changesOf(form, editing.base()) : null;

    const stored = await editing.submit(
      async () => {
        let monster: FullMonster;
        if (!current) {
          monster = (await createMutation.mutateAsync([campaignId, createBodyOf(form)])) as FullMonster;
        } else if (changes && (Object.keys(changes.fields).length > 0 || Object.keys(changes.statBlock).length > 0)) {
          const statBlock = Object.keys(changes.statBlock).length > 0 ? { statBlock: { ...changes.statBlock, expectedVersion: current.statBlock.version } } : {};
          monster = (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes.fields, ...statBlock, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateMonsterBody,
          ])) as unknown as FullMonster;
        } else {
          monster = current;
        }
        // The monster is stored now: a refused share must not send it again (a new monster would be
        // created twice), so it is reported on its own and can be set again in the editor.
        try {
          await syncSavedContentShare(campaignId, monster.assetId, {
            wasActive: current?.status === "ACTIVE",
            active: monster.status === "ACTIVE",
            share,
            wanted: shareAudienceOf(form.audience, form.recipientMemberIds),
          });
        } catch (error) {
          shareFailure.value = t(errorMessageKey(error));
        }
        return monster;
      },
      {
        messageOf,
        reload: async () => {
          await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") });
          if (current) await queryClient.invalidateQueries({ queryKey: editableMonsterQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableMonsterQuery(campaignId, stored.id).queryKey, stored);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "monsters") }),
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") }),
    ]);
    return stored;
  }

  return {
    form,
    errors,
    derived,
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

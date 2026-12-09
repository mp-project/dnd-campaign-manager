import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { type ContentAudience, type ContentShare, shareAudienceOf, syncSavedContentShare } from "@/modules/content-shares/api";

import {
  createFaction,
  type CreateFactionBody,
  type FactionState,
  type FactionType,
  type FullFaction,
  updateFaction,
  type UpdateFactionBody,
} from "./api";
import { editableFactionQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const EPITHET_MAX = 160;
const EMBLEM_MAX = 500;
const MOTTO_MAX = 200;
const GOALS_MAX = 5_000;
const DESCRIPTION_MAX = 50_000;
const SECRET_MAX = 20_000;
const GM_NOTES_MAX = 20_000;
const APPROX_MEMBERS_MAX = 100_000_000;

export type FactionForm = {
  name: string;
  type: FactionType;
  epithet: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  /** Who sees the faction: game master and editors only, every player, or the chosen players (its share). */
  audience: ContentAudience;
  /** Membership ids of the chosen players. */
  recipientMemberIds: string[];
  state: FactionState;
  /** The asset of the place where the faction has its seat; empty for none. */
  seatLocationAssetId: string;
  /** The game master's estimate, typed as text; empty for none. */
  approxMembers: string;
  emblem: string;
  motto: string;
  goals: string;
  description: string;
  secret: string;
  secretRevealed: boolean;
  gmNotes: string;
};

export function factionFormOf(faction: FullFaction, share: ContentShare | null): FactionForm {
  return {
    name: faction.name,
    type: faction.type,
    epithet: faction.epithet ?? "",
    summary: faction.summary ?? "",
    status: faction.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    audience: share ? share.audience : "GM",
    recipientMemberIds: share ? [...share.recipientMemberIds] : [],
    state: faction.state,
    seatLocationAssetId: faction.seatLocationAssetId ?? "",
    approxMembers: faction.approxMembers === null ? "" : String(faction.approxMembers),
    emblem: faction.emblem ?? "",
    motto: faction.motto ?? "",
    goals: faction.goals,
    description: faction.description,
    secret: faction.secret ?? "",
    secretRevealed: faction.secretRevealedAt !== null,
    gmNotes: faction.gmNotes ?? "",
  };
}

export function blankFactionForm(): FactionForm {
  return {
    name: "",
    type: "GUILD",
    epithet: "",
    summary: "",
    status: "ACTIVE",
    audience: "GM",
    recipientMemberIds: [],
    state: "ACTIVE",
    seatLocationAssetId: "",
    approxMembers: "",
    emblem: "",
    motto: "",
    goals: "",
    description: "",
    secret: "",
    secretRevealed: false,
    gmNotes: "",
  };
}

const trimmed = (value: string) => value.trim() || null;

/** The estimate as a number; null when empty, NaN when it is no whole number (refused by `checkFaction`). */
function countOf(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

/** The faction's values as the API takes them (without the share, which has its own route). */
function valuesOf(form: FactionForm) {
  const secret = trimmed(form.secret);
  return {
    name: form.name.trim(),
    type: form.type,
    epithet: trimmed(form.epithet),
    summary: trimmed(form.summary),
    status: form.status,
    state: form.state,
    seatLocationAssetId: form.seatLocationAssetId || null,
    approxMembers: countOf(form.approxMembers),
    emblem: trimmed(form.emblem),
    motto: trimmed(form.motto),
    goals: form.goals,
    description: form.description,
    secret,
    // Without a secret there is nothing to reveal.
    secretRevealed: secret !== null && form.secretRevealed,
    gmNotes: trimmed(form.gmNotes),
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request: empty optional values left out (a new faction has no secret to reveal yet). */
export function createBodyOf(form: FactionForm): CreateFactionBody {
  return Object.fromEntries(
    Object.entries(valuesOf(form)).filter(([key, value]) => value !== null && key !== "secretRevealed"),
  ) as CreateFactionBody;
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: FactionForm, base: FactionForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

export type FactionErrorField =
  | "name"
  | "epithet"
  | "summary"
  | "recipientMemberIds"
  | "seatLocationAssetId"
  | "approxMembers"
  | "emblem"
  | "motto"
  | "goals"
  | "description"
  | "secret"
  | "gmNotes";
export type FactionErrors = Record<FactionErrorField, string>;
export type FactionSection = "basics" | "visibility" | "standing" | "presentation" | "secrets";
/** Which editor section shows a field. */
export const FACTION_FIELD_SECTIONS: Record<FactionErrorField, FactionSection> = {
  name: "basics",
  epithet: "basics",
  summary: "basics",
  recipientMemberIds: "visibility",
  seatLocationAssetId: "standing",
  approxMembers: "standing",
  emblem: "presentation",
  motto: "presentation",
  goals: "presentation",
  description: "presentation",
  secret: "secrets",
  gmNotes: "secrets",
};
const FIELDS = Object.keys(FACTION_FIELD_SECTIONS) as FactionErrorField[];

type Issue = { key: string; params?: Record<string, number> };

/** The API's rules for a faction, as issues by field (`factions.editor.errors.<key>`). */
export function checkFaction(form: FactionForm): Map<FactionErrorField, Issue> {
  const issues = new Map<FactionErrorField, Issue>();
  const values = valuesOf(form);
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);
  const set = (field: FactionErrorField, issue: Issue | null) => {
    if (issue && !issues.has(field)) issues.set(field, issue);
  };
  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  set("epithet", tooLong(values.epithet, EPITHET_MAX));
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  if (form.status === "ACTIVE" && form.audience === "SELECTED_PLAYERS" && form.recipientMemberIds.length === 0) set("recipientMemberIds", { key: "recipientsRequired" });
  const count = values.approxMembers;
  if (count !== null && (Number.isNaN(count) || count > APPROX_MEMBERS_MAX)) set("approxMembers", { key: "count" });
  set("emblem", tooLong(values.emblem, EMBLEM_MAX));
  set("motto", tooLong(values.motto, MOTTO_MAX));
  set("goals", tooLong(values.goals, GOALS_MAX));
  set("description", tooLong(values.description, DESCRIPTION_MAX));
  set("secret", tooLong(values.secret, SECRET_MAX));
  set("gmNotes", tooLong(values.gmNotes, GM_NOTES_MAX));
  return issues;
}

/** The codes the API gives for the seat. */
const LOCATION_CODES = ["LOCATION_MISSING", "LOCATION_ARCHIVED"] as const;
function fieldOf(path: readonly string[]): FactionErrorField | null {
  const first = path[0];
  if (first === "secretRevealed") return "secret";
  return first && first in FACTION_FIELD_SECTIONS ? (first as FactionErrorField) : null;
}

/**
 * The editing of one faction in the drawer: the form (the faction and who sees it, which is its
 * share), the checks before sending and saving (create, or only the changed fields with both
 * versions; then the share is created, changed or ended). Members and relationships are links,
 * saved at once by their own sections.
 */
export function useFactionEditing(options: {
  campaignId: Ref<string | null>;
  /** The faction being edited; null for a new one (or while it loads). */
  faction: Ref<FullFaction | null>;
  /** Its share; null when only game master and editors see it. */
  share: Ref<ContentShare | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createFaction>) => createFaction(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateFaction>) => updateFaction(...args) });

  const editing = useVersionedForm<FactionForm>({
    stored: () => (options.faction.value ? factionFormOf(options.faction.value, options.share.value) : null),
    blank: blankFactionForm,
    key: options.key,
    same,
  });
  const form = editing.form as FactionForm;
  /** Set when the faction was saved but its share could not be changed (the page says so). */
  const shareFailure = ref("");
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as FactionErrors);

  // A marked field stops being marked once it is changed; the next save checks everything again.
  for (const field of FIELDS) {
    watch(() => form[field], () => {
      errors[field] = "";
    }, { deep: true });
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
    for (const [field, issue] of checkFaction(form)) {
      // i18n-dynamic: factions.editor.errors.*
      errors[field] = t(`factions.editor.errors.${issue.key}` as never, issue.params ?? {});
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names (the seat), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    const details = error.details as { issues?: unknown } | unknown[] | null | undefined;
    const issues = Array.isArray(details) ? details : Array.isArray((details as { issues?: unknown })?.issues) ? (details as { issues: unknown[] }).issues : [];
    let named = false;
    for (const issue of issues as Array<{ path?: unknown; instancePath?: unknown; code?: unknown }>) {
      const path =
        typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
      const code = typeof issue.code === "string" ? issue.code : "";
      const field = fieldOf(path);
      if (!field || errors[field]) continue;
      // i18n-dynamic: factions.editor.errors.*
      errors[field] = (LOCATION_CODES as readonly string[]).includes(code) ? t(`factions.editor.errors.${code}` as never) : t("factions.editor.errors.rule");
      named = true;
    }
    if (named) return t("factions.editor.errors.refused");
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored faction, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullFaction | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    shareFailure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.faction.value;
    const share = options.share.value;
    const changes = current ? changesOf(form, editing.base()) : null;

    const stored = await editing.submit(
      async () => {
        let faction: FullFaction;
        if (!current) {
          faction = (await createMutation.mutateAsync([campaignId, createBodyOf(form)])) as FullFaction;
        } else if (changes && Object.keys(changes).length > 0) {
          faction = (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateFactionBody,
          ])) as unknown as FullFaction;
        } else {
          faction = current;
        }
        // The faction is stored now: a refused share must not send it again (a new faction would be
        // created twice), so it is reported on its own and can be set again in the editor.
        try {
          await syncSavedContentShare(campaignId, faction.assetId, {
            wasActive: current?.status === "ACTIVE",
            active: faction.status === "ACTIVE",
            share,
            wanted: shareAudienceOf(form.audience, form.recipientMemberIds),
          });
        } catch (error) {
          shareFailure.value = t(errorMessageKey(error));
        }
        return faction;
      },
      {
        messageOf,
        reload: async () => {
          await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") });
          if (current) await queryClient.invalidateQueries({ queryKey: editableFactionQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableFactionQuery(campaignId, stored.id).queryKey, stored);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "factions") }),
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

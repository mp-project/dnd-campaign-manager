import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, type Ref, ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { STAT_BLOCK_PARTS } from "@/modules/actors/model";
import {
  blankStatBlockForm,
  changedStatBlockParts,
  checkStatBlock,
  liveDerived,
  proficiencyBonusOfLevel,
  type StatBlockForm,
  statBlockFormOf,
  statBlockPathOf,
  statBlockValuesOf,
} from "@/modules/actors/statBlockEditing";
import { type ContentAudience, type ContentShare, shareAudienceOf, syncSavedContentShare } from "@/modules/content-shares/api";

import { createNpc, type CreateNpcBody, type FullNpc, type NpcAttitude, type NpcLifeStatus, type NpcRole, updateNpc, type UpdateNpcBody } from "./api";
import { editableNpcQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const ROLE_LABEL_MAX = 80;
const EPITHET_MAX = 160;
const SPECIES_TEXT_MAX = 80;
const APPEARANCE_MAX = 2_000;
const VOICE_MAX = 500;
const DESCRIPTION_MAX = 50_000;
const SECRET_MAX = 20_000;
const GM_NOTES_MAX = 20_000;
const LEVEL_MAX = 20;

/** Where the species comes from: content of the compendium, or the game master's own words. */
export type SpeciesSource = "COMPENDIUM" | "TEXT";

/**
 * The person's fields, and its stat block's (the same form as a monster's, spread in so a field
 * somebody else changed is marked like any other). The stat block's fields are kept while
 * `hasStatBlock` is off, so switching it on again brings them back until saved.
 */
export type NpcForm = StatBlockForm & {
  /** Whether the person has a stat block; switching it off removes it when saved. */
  hasStatBlock: boolean;
  /** The person's level for the stat block's proficiency bonus; empty counts as 1. */
  level: string;
  name: string;
  role: NpcRole;
  roleLabel: string;
  epithet: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  /** Who sees the person: game master and editors only, every player, or the chosen players (its share). */
  audience: ContentAudience;
  /** Membership ids of the chosen players. */
  recipientMemberIds: string[];
  attitude: NpcAttitude;
  lifeStatus: NpcLifeStatus;
  speciesSource: SpeciesSource;
  /** The species asset; null for none. Only sent while `speciesSource` is `COMPENDIUM`. */
  speciesAssetId: string | null;
  /** Only sent while `speciesSource` is `TEXT`. */
  speciesText: string;
  /** The asset of the place where the person stays; empty for unknown. */
  locationAssetId: string;
  appearance: string;
  voice: string;
  description: string;
  secret: string;
  secretRevealed: boolean;
  gmNotes: string;
};

export function npcFormOf(npc: FullNpc, share: ContentShare | null): NpcForm {
  return {
    ...(npc.statBlock ? statBlockFormOf(npc.statBlock) : blankStatBlockForm()),
    hasStatBlock: npc.statBlock !== null,
    level: npc.level === null ? "" : String(npc.level),
    name: npc.name,
    role: npc.role,
    roleLabel: npc.roleLabel ?? "",
    epithet: npc.epithet ?? "",
    summary: npc.summary ?? "",
    status: npc.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    audience: share ? share.audience : "GM",
    recipientMemberIds: share ? [...share.recipientMemberIds] : [],
    attitude: npc.attitude,
    lifeStatus: npc.lifeStatus,
    speciesSource: npc.speciesText !== null ? "TEXT" : "COMPENDIUM",
    speciesAssetId: npc.speciesAssetId,
    speciesText: npc.speciesText ?? "",
    locationAssetId: npc.locationAssetId ?? "",
    appearance: npc.appearance ?? "",
    voice: npc.voice ?? "",
    description: npc.description,
    secret: npc.secret ?? "",
    secretRevealed: npc.secretRevealedAt !== null,
    gmNotes: npc.gmNotes ?? "",
  };
}

export function blankNpcForm(): NpcForm {
  return {
    ...blankStatBlockForm(),
    hasStatBlock: false,
    level: "",
    name: "",
    role: "NEUTRAL",
    roleLabel: "",
    epithet: "",
    summary: "",
    status: "ACTIVE",
    audience: "GM",
    recipientMemberIds: [],
    attitude: "NEUTRAL",
    lifeStatus: "ALIVE",
    speciesSource: "COMPENDIUM",
    speciesAssetId: null,
    speciesText: "",
    locationAssetId: "",
    appearance: "",
    voice: "",
    description: "",
    secret: "",
    secretRevealed: false,
    gmNotes: "",
  };
}

const trimmed = (value: string) => value.trim() || null;

/** A whole number, null when empty, NaN for anything else. */
function wholeOf(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

/** The person's values as the API takes them (without the share, which has its own route). */
function valuesOf(form: NpcForm) {
  const secret = trimmed(form.secret);
  const compendium = form.speciesSource === "COMPENDIUM";
  return {
    name: form.name.trim(),
    role: form.role,
    roleLabel: trimmed(form.roleLabel),
    epithet: trimmed(form.epithet),
    summary: trimmed(form.summary),
    status: form.status,
    attitude: form.attitude,
    lifeStatus: form.lifeStatus,
    // One of the two, never both: the other source is emptied.
    speciesAssetId: compendium ? form.speciesAssetId || null : null,
    speciesText: compendium ? null : trimmed(form.speciesText),
    locationAssetId: form.locationAssetId || null,
    appearance: trimmed(form.appearance),
    voice: trimmed(form.voice),
    description: form.description,
    secret,
    // Without a secret there is nothing to reveal.
    secretRevealed: secret !== null && form.secretRevealed,
    gmNotes: trimmed(form.gmNotes),
    level: wholeOf(form.level),
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request: empty optional values left out (a new person has no secret to reveal yet), the stat block if wanted. */
export function createBodyOf(form: NpcForm): CreateNpcBody {
  const values = Object.fromEntries(
    Object.entries(valuesOf(form)).filter(([key, value]) => value !== null && key !== "secretRevealed"),
  );
  return { ...values, ...(form.hasStatBlock ? { statBlock: statBlockValuesOf(form) } : {}) } as CreateNpcBody;
}

type StatBlockChange = NonNullable<UpdateNpcBody["statBlock"]> | null;

/**
 * The fields an update sends: those whose value differs from what the form started from, and the
 * stat block: a new one (`expectedVersion: null`), its changed parts with `version`, or null to remove it.
 */
export function changesOf(form: NpcForm, base: NpcForm, statBlockVersion: number | null): Partial<Values> & { statBlock?: StatBlockChange } {
  const next = valuesOf(form);
  const before = valuesOf(base);
  const changes: Partial<Values> & { statBlock?: StatBlockChange } = Object.fromEntries(
    Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])),
  );
  if (form.hasStatBlock && !base.hasStatBlock) {
    changes.statBlock = { ...statBlockValuesOf(form), expectedVersion: null } as StatBlockChange;
  } else if (!form.hasStatBlock && base.hasStatBlock) {
    changes.statBlock = null;
  } else if (form.hasStatBlock && statBlockVersion !== null) {
    const parts = changedStatBlockParts(form, base);
    if (Object.keys(parts).length > 0) changes.statBlock = { ...parts, expectedVersion: statBlockVersion } as StatBlockChange;
  }
  return changes;
}

export type NpcErrorField =
  | "name"
  | "roleLabel"
  | "epithet"
  | "summary"
  | "recipientMemberIds"
  | "species"
  | "locationAssetId"
  | "appearance"
  | "voice"
  | "description"
  | "secret"
  | "gmNotes"
  | "level";
export type NpcErrors = Record<NpcErrorField, string>;
/** `statBlock`, `statBlockDetails`, `statBlockTraits`: the stat block's sections (only while it is on). */
export type NpcSection = "basics" | "visibility" | "standing" | "presentation" | "secrets" | "statBlock" | "statBlockDetails" | "statBlockTraits";
/** Which editor section shows a field. */
export const NPC_FIELD_SECTIONS: Record<NpcErrorField, NpcSection> = {
  name: "basics",
  roleLabel: "basics",
  epithet: "basics",
  summary: "basics",
  recipientMemberIds: "visibility",
  species: "standing",
  locationAssetId: "standing",
  appearance: "presentation",
  voice: "presentation",
  description: "presentation",
  secret: "secrets",
  gmNotes: "secrets",
  level: "statBlock",
};

/** The section of a stat block field (`abilities.str.score`, `senses.DARKVISION`, `traits.<key>.name` …). */
export function statBlockSectionOf(path: string): NpcSection {
  const first = path.split(".")[0] ?? "";
  if (first === "traits") return "statBlockTraits";
  if (["skills", "speeds", "senses", "languages", "defenses"].includes(first)) return "statBlockDetails";
  return "statBlock";
}
const FIELDS = Object.keys(NPC_FIELD_SECTIONS) as NpcErrorField[];

type Issue = { key: string; params?: Record<string, number> };

/** The API's rules for a person, as issues by field (`npcs.editor.errors.<key>`). */
export function checkNpc(form: NpcForm): Map<NpcErrorField, Issue> {
  const issues = new Map<NpcErrorField, Issue>();
  const values = valuesOf(form);
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);
  const set = (field: NpcErrorField, issue: Issue | null) => {
    if (issue && !issues.has(field)) issues.set(field, issue);
  };
  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  set("roleLabel", tooLong(values.roleLabel, ROLE_LABEL_MAX));
  set("epithet", tooLong(values.epithet, EPITHET_MAX));
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  if (form.status === "ACTIVE" && form.audience === "SELECTED_PLAYERS" && form.recipientMemberIds.length === 0) set("recipientMemberIds", { key: "recipientsRequired" });
  set("species", tooLong(values.speciesText, SPECIES_TEXT_MAX));
  set("appearance", tooLong(values.appearance, APPEARANCE_MAX));
  set("voice", tooLong(values.voice, VOICE_MAX));
  set("description", tooLong(values.description, DESCRIPTION_MAX));
  set("secret", tooLong(values.secret, SECRET_MAX));
  set("gmNotes", tooLong(values.gmNotes, GM_NOTES_MAX));
  const level = values.level;
  if (form.hasStatBlock && level !== null && (Number.isNaN(level) || level < 1 || level > LEVEL_MAX)) {
    set("level", { key: "level", params: { max: LEVEL_MAX } });
  }
  return issues;
}

/** The field an issue of the API names (its path), with the codes the API gives for the place. */
const LOCATION_CODES = ["LOCATION_MISSING", "LOCATION_ARCHIVED"] as const;
function fieldOf(path: readonly string[]): NpcErrorField | null {
  const first = path[0];
  if (first === "speciesAssetId" || first === "speciesText") return "species";
  if (first === "secretRevealed") return "secret";
  return first && first in NPC_FIELD_SECTIONS ? (first as NpcErrorField) : null;
}

/**
 * The editing of one person in the drawer: the form (the person and who sees it, which is its
 * share), the checks before sending and saving (create, or only the changed fields with both
 * versions; then the share is created, changed or ended). Built on `useVersionedForm` like the
 * other editors.
 */
export function useNpcEditing(options: {
  campaignId: Ref<string | null>;
  /** The person being edited; null for a new one (or while it loads). */
  npc: Ref<FullNpc | null>;
  /** Its share; null when only game master and editors see it. */
  share: Ref<ContentShare | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createNpc>) => createNpc(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateNpc>) => updateNpc(...args) });

  const editing = useVersionedForm<NpcForm>({
    stored: () => (options.npc.value ? npcFormOf(options.npc.value, options.share.value) : null),
    blank: blankNpcForm,
    key: options.key,
    same,
  });
  const form = editing.form as NpcForm;
  /** Set when the person was saved but its share could not be changed (the page says so). */
  const shareFailure = ref("");
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as NpcErrors);
  /** Issues of the stat block by field path (`abilities.str.score` …). */
  const statBlockErrors = reactive<Record<string, string>>({});
  /** The values the stat block shows while typing, with the proficiency bonus of the level. */
  const derived = computed(() => liveDerived(form, proficiencyBonusOfLevel(Number(form.level) || 1)));

  // A marked field stops being marked once it is changed; the next save checks everything again.
  const sourceOf = (field: NpcErrorField) =>
    field === "species" ? () => [form.speciesSource, form.speciesAssetId, form.speciesText] : () => form[field];
  for (const field of FIELDS) {
    watch(sourceOf(field), () => {
      errors[field] = "";
    }, { deep: true });
  }

  // The stat block's parts likewise; switching it off drops all of its marks.
  for (const part of [...STAT_BLOCK_PARTS, "hasStatBlock"] as const) {
    watch(() => form[part], () => {
      for (const path of Object.keys(statBlockErrors)) {
        if (part === "hasStatBlock" || path === part || path.startsWith(`${part}.`)) delete statBlockErrors[path];
      }
    }, { deep: true });
  }

  function clearErrors(): void {
    for (const field of FIELDS) errors[field] = "";
    for (const path of Object.keys(statBlockErrors)) delete statBlockErrors[path];
  }

  function reset(): void {
    editing.discard();
    clearErrors();
  }

  function check(): boolean {
    clearErrors();
    for (const [field, issue] of checkNpc(form)) {
      // i18n-dynamic: npcs.editor.errors.*
      errors[field] = t(`npcs.editor.errors.${issue.key}` as never, issue.params ?? {});
    }
    if (form.hasStatBlock) {
      for (const [path, issue] of checkStatBlock(form)) {
        // i18n-dynamic: actors.editor.errors.*
        statBlockErrors[path] = t(`actors.editor.errors.${issue.key}` as never, issue.params ?? {});
      }
    }
    return FIELDS.every((field) => !errors[field]) && Object.keys(statBlockErrors).length === 0;
  }

  /** Marks the fields the API names (the species it may not use, the place), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    const details = error.details as { issues?: unknown } | unknown[] | null | undefined;
    const issues = Array.isArray(details) ? details : Array.isArray((details as { issues?: unknown })?.issues) ? (details as { issues: unknown[] }).issues : [];
    let named = false;
    for (const issue of issues as Array<{ path?: unknown; instancePath?: unknown; code?: unknown }>) {
      const path =
        typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
      const code = typeof issue.code === "string" ? issue.code : "";
      if (path[0] === "statBlock") {
        const statPath = statBlockPathOf(path.slice(1), form);
        if (statPath && !statBlockErrors[statPath]) {
          statBlockErrors[statPath] = t("npcs.editor.errors.rule");
          named = true;
        }
        continue;
      }
      const field = fieldOf(path);
      if (!field || errors[field]) continue;
      // i18n-dynamic: npcs.editor.errors.*
      errors[field] = (LOCATION_CODES as readonly string[]).includes(code)
        ? t(`npcs.editor.errors.${code}` as never)
        : field === "species" && error.status === 409
          ? t("npcs.editor.errors.speciesUnavailable")
          : t("npcs.editor.errors.rule");
      named = true;
    }
    if (named) return t("npcs.editor.errors.refused");
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored person, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullNpc | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    shareFailure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.npc.value;
    const share = options.share.value;
    const changes = current ? changesOf(form, editing.base(), current.statBlock?.version ?? null) : null;

    const stored = await editing.submit(
      async () => {
        let npc: FullNpc;
        if (!current) {
          npc = (await createMutation.mutateAsync([campaignId, createBodyOf(form)])) as FullNpc;
        } else if (changes && Object.keys(changes).length > 0) {
          npc = (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateNpcBody,
          ])) as unknown as FullNpc;
        } else {
          npc = current;
        }
        // The person is stored now: a refused share must not send it again (a new person would be
        // created twice), so it is reported on its own and can be set again in the editor.
        try {
          await syncSavedContentShare(campaignId, npc.assetId, {
            wasActive: current?.status === "ACTIVE",
            active: npc.status === "ACTIVE",
            share,
            wanted: shareAudienceOf(form.audience, form.recipientMemberIds),
          });
        } catch (error) {
          shareFailure.value = t(errorMessageKey(error));
        }
        return npc;
      },
      {
        messageOf,
        reload: async () => {
          await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") });
          if (current) await queryClient.invalidateQueries({ queryKey: editableNpcQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableNpcQuery(campaignId, stored.id).queryKey, stored);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "npcs") }),
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") }),
    ]);
    return stored;
  }

  return {
    form,
    errors,
    statBlockErrors,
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

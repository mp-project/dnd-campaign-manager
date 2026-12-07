import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { numberOf } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import {
  type ContentShare,
  createContentShare,
  revokeContentShare,
  type ShareAudience,
  updateContentShare,
} from "@/modules/content-shares/api";

import {
  createLocation,
  type CreateLocationBody,
  type FullLocation,
  type LocationAccessibility,
  type LocationCondition,
  type LocationConnection,
  type LocationType,
  updateLocation,
  type UpdateLocationBody,
} from "./api";
import type { DANGERS, TRAVEL_MODES, WAY_KINDS } from "./model";
import { editableLocationQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const EPITHET_MAX = 160;
const ACCESS_CONDITION_MAX = 2_000;
const DESCRIPTION_MAX = 50_000;
const SECRET_MAX = 20_000;
const GM_NOTES_MAX = 20_000;
const WAY_NOTE_MAX = 500;
/** As many ways as a place may name (the API's limit). */
export const WAYS_MAX = 50;
/** Longest journey a way names: a year, in minutes. */
const TRAVEL_MINUTES_MAX = 525_600;

/** Who sees the place: nobody but game master and editors, every player, or the chosen players (its share). */
export type LocationAudience = "GM" | ShareAudience["audience"];

/** One way to another place, as typed: the travel time as hours and minutes. */
export type WayRow = {
  key: string;
  targetId: string;
  kind: (typeof WAY_KINDS)[number];
  hours: string;
  minutes: string;
  travelMode: (typeof TRAVEL_MODES)[number] | "";
  danger: (typeof DANGERS)[number] | "";
  bidirectional: boolean;
  note: string;
};

export type LocationForm = {
  name: string;
  type: LocationType;
  /** The place it lies in; empty at the top. */
  parentId: string;
  epithet: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  audience: LocationAudience;
  /** Membership ids of the chosen players. */
  recipientMemberIds: string[];
  accessibility: LocationAccessibility;
  accessCondition: string;
  condition: LocationCondition;
  description: string;
  secret: string;
  secretRevealed: boolean;
  gmNotes: string;
  ways: WayRow[];
};

function wayRowOf(connection: LocationConnection): WayRow {
  const minutes = connection.travelMinutes;
  return {
    key: connection.key,
    targetId: connection.targetId,
    kind: connection.kind,
    hours: minutes === null ? "" : String(Math.floor(minutes / 60)),
    minutes: minutes === null ? "" : String(minutes % 60),
    travelMode: connection.travelMode ?? "",
    danger: connection.danger ?? "",
    bidirectional: connection.bidirectional,
    note: connection.note ?? "",
  };
}

export function locationFormOf(place: FullLocation, share: ContentShare | null): LocationForm {
  return {
    name: place.name,
    type: place.type,
    parentId: place.parentId ?? "",
    epithet: place.epithet ?? "",
    summary: place.summary ?? "",
    status: place.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    audience: share ? share.audience : "GM",
    recipientMemberIds: share ? [...share.recipientMemberIds] : [],
    accessibility: place.accessibility,
    accessCondition: place.accessCondition ?? "",
    condition: place.condition,
    description: place.description,
    secret: place.secret ?? "",
    secretRevealed: place.secretRevealedAt !== null,
    gmNotes: place.gmNotes ?? "",
    ways: place.connections.map(wayRowOf),
  };
}

export function blankLocationForm(defaults: Partial<LocationForm> = {}): LocationForm {
  return {
    name: "",
    type: "WORLD",
    parentId: "",
    epithet: "",
    summary: "",
    status: "ACTIVE",
    audience: "GM",
    recipientMemberIds: [],
    accessibility: "OPEN",
    accessCondition: "",
    condition: "INTACT",
    description: "",
    secret: "",
    secretRevealed: false,
    gmNotes: "",
    ways: [],
    ...defaults,
  };
}

/** A key no way of the form uses yet (`way-<n>`; keys stay when a way changes). */
export function freeWayKey(rows: readonly WayRow[]): string {
  const used = new Set(rows.map((row) => row.key));
  let index = rows.length + 1;
  while (used.has(`way-${index}`)) index += 1;
  return `way-${index}`;
}

const trimmed = (value: string) => value.trim() || null;

/** The travel time in minutes; null when nothing is typed. */
export function travelMinutesOf(row: Pick<WayRow, "hours" | "minutes">): number | null {
  const hours = numberOf(row.hours);
  const minutes = numberOf(row.minutes);
  if (hours === null && minutes === null) return null;
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

function connectionsOf(form: LocationForm): LocationConnection[] {
  return form.ways.map((row) => ({
    key: row.key,
    targetId: row.targetId,
    kind: row.kind,
    travelMinutes: travelMinutesOf(row),
    travelMode: row.travelMode || null,
    danger: row.danger || null,
    bidirectional: row.bidirectional,
    note: trimmed(row.note),
  }));
}

/** The place's values as the API takes them (without the share, which has its own route). */
function valuesOf(form: LocationForm) {
  const open = form.accessibility === "OPEN";
  const secret = trimmed(form.secret);
  return {
    name: form.name.trim(),
    type: form.type,
    parentId: form.parentId || null,
    epithet: trimmed(form.epithet),
    summary: trimmed(form.summary),
    status: form.status,
    accessibility: form.accessibility,
    // An open place has no condition of entry.
    accessCondition: open ? null : trimmed(form.accessCondition),
    condition: form.condition,
    description: form.description,
    secret,
    // Without a secret there is nothing to reveal.
    secretRevealed: secret !== null && form.secretRevealed,
    gmNotes: trimmed(form.gmNotes),
    connections: connectionsOf(form),
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A create request: empty optional values left out (a new place has no secret to reveal yet). */
export function createBodyOf(form: LocationForm): CreateLocationBody {
  return Object.fromEntries(
    Object.entries(valuesOf(form)).filter(([key, value]) => value !== null && key !== "secretRevealed"),
  ) as CreateLocationBody;
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: LocationForm, base: LocationForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

/** The share the form asks for; null for "game master only". */
export function audienceOf(form: LocationForm): ShareAudience | null {
  return form.audience === "GM"
    ? null
    : { audience: form.audience, recipientMemberIds: form.audience === "SELECTED_PLAYERS" ? [...form.recipientMemberIds] : [] };
}

export type LocationErrorField =
  | "name"
  | "type"
  | "parentId"
  | "epithet"
  | "summary"
  | "recipientMemberIds"
  | "accessCondition"
  | "description"
  | "secret"
  | "gmNotes"
  | "ways";
export type LocationErrors = Record<LocationErrorField, string>;
export type LocationSection = "basics" | "visibility" | "access" | "texts" | "ways";
/** Which editor section shows a field. */
export const LOCATION_FIELD_SECTIONS: Record<LocationErrorField, LocationSection> = {
  name: "basics",
  type: "basics",
  parentId: "basics",
  epithet: "basics",
  summary: "basics",
  recipientMemberIds: "visibility",
  accessCondition: "access",
  description: "texts",
  secret: "texts",
  gmNotes: "texts",
  ways: "ways",
};
const FIELDS = Object.keys(LOCATION_FIELD_SECTIONS) as LocationErrorField[];

type Issue = { key: string; params?: Record<string, number> };

/**
 * The API's rules for a place, as issues by field (`locations.editor.errors.<key>`). Whether the
 * parent fits is checked again by the API (another place may have changed meanwhile).
 */
export function checkLocation(form: LocationForm, fits: (parentId: string) => boolean): Map<LocationErrorField, Issue> {
  const issues = new Map<LocationErrorField, Issue>();
  const values = valuesOf(form);
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);
  const set = (field: LocationErrorField, issue: Issue | null) => {
    if (issue && !issues.has(field)) issues.set(field, issue);
  };
  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  if (values.parentId && !fits(values.parentId)) set("parentId", { key: "parentLevel" });
  set("epithet", tooLong(values.epithet, EPITHET_MAX));
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  if (form.audience === "SELECTED_PLAYERS" && form.recipientMemberIds.length === 0) set("recipientMemberIds", { key: "recipientsRequired" });
  set("accessCondition", tooLong(values.accessCondition, ACCESS_CONDITION_MAX));
  set("description", tooLong(values.description, DESCRIPTION_MAX));
  set("secret", tooLong(values.secret, SECRET_MAX));
  set("gmNotes", tooLong(values.gmNotes, GM_NOTES_MAX));
  if (form.ways.length > WAYS_MAX) set("ways", { key: "rowsMax", params: { max: WAYS_MAX } });
  const targets = new Set<string>();
  for (const row of form.ways) {
    if (!row.targetId) set("ways", { key: "wayTarget" });
    else if (targets.has(row.targetId)) set("ways", { key: "wayTwice" });
    targets.add(row.targetId);
    const hours = numberOf(row.hours);
    const minutes = numberOf(row.minutes);
    const wholeOrEmpty = (value: number | null) => value === null || (Number.isInteger(value) && value >= 0);
    const total = travelMinutesOf(row);
    if (!wholeOrEmpty(hours) || !wholeOrEmpty(minutes) || (minutes !== null && minutes > 59) || total === 0 || (total ?? 0) > TRAVEL_MINUTES_MAX) {
      set("ways", { key: "wayDuration" });
    }
    if (row.note.trim().length > WAY_NOTE_MAX) set("ways", { key: "tooLong", params: { max: WAY_NOTE_MAX } });
  }
  return issues;
}

const PARENT_CODES = ["PARENT_LEVEL", "PARENT_ARCHIVED", "PARENT_MISSING"] as const;

/**
 * The editing of one place in the drawer: the form (the place and who sees it, which is its share),
 * the checks before sending and saving (create, or only the changed fields with both versions;
 * then the share is created, changed or ended). Built on `useVersionedForm` like the other editors.
 */
export function useLocationEditing(options: {
  campaignId: Ref<string | null>;
  /** The place being edited; null for a new one (or while it loads). */
  place: Ref<FullLocation | null>;
  /** Its share; null when only game master and editors see it. */
  share: Ref<ContentShare | null>;
  key: () => unknown;
  /** Defaults of a new place ("Unterort anlegen" names the parent and a fitting kind). */
  defaults: () => Partial<LocationForm>;
  /** Whether a parent fits the form's kind (and isn't the place or below it). */
  fits: (form: LocationForm, parentId: string) => boolean;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createLocation>) => createLocation(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateLocation>) => updateLocation(...args) });

  const editing = useVersionedForm<LocationForm>({
    stored: () => (options.place.value ? locationFormOf(options.place.value, options.share.value) : null),
    blank: () => blankLocationForm(options.defaults()),
    key: options.key,
    same,
  });
  const form = editing.form as LocationForm;
  /** Set when the place was saved but its share could not be changed (the page says so). */
  const shareFailure = ref("");
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as LocationErrors);

  // A marked field stops being marked once it is changed; the next save checks everything again.
  const sourceOf = (field: LocationErrorField) => (field === "ways" ? () => form.ways : () => form[field]);
  for (const field of FIELDS) {
    watch(sourceOf(field), () => {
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
    for (const [field, issue] of checkLocation(form, (parentId) => options.fits(form, parentId))) {
      // i18n-dynamic: locations.editor.errors.*
      errors[field] = t(`locations.editor.errors.${issue.key}` as never, issue.params ?? {});
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names (the parent's issue codes, the ways), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    const details = error.details as { issues?: unknown; blockingUsages?: unknown } | unknown[] | null | undefined;
    const issues = Array.isArray(details) ? details : Array.isArray((details as { issues?: unknown })?.issues) ? ((details as { issues: unknown[] }).issues) : [];
    let named = false;
    for (const issue of issues as Array<{ path?: unknown; instancePath?: unknown; code?: unknown }>) {
      const path =
        typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
      const code = typeof issue.code === "string" ? issue.code : "";
      // The API names the parent of the place it checked: when this place's own parent fits its
      // kind, the refusal is about a place inside it, which no longer fits the new kind.
      const ownParentFits = !form.parentId || options.fits(form, form.parentId);
      const childIssue = code === "PARENT_LEVEL" && ownParentFits && form.type !== options.place.value?.type;
      const first = childIssue ? "type" : path[0] === "connections" ? "ways" : path[0] === "secretRevealed" ? "secret" : path[0];
      if (!first || !(first in LOCATION_FIELD_SECTIONS) || errors[first as LocationErrorField]) continue;
      // i18n-dynamic: locations.editor.errors.*
      errors[first as LocationErrorField] = childIssue
        ? t("locations.editor.errors.childLevel")
        : (PARENT_CODES as readonly string[]).includes(code)
          ? t(`locations.editor.errors.${code}` as never)
          : first === "ways"
            ? t("locations.editor.errors.wayMissing")
            : t("locations.editor.errors.rule");
      named = true;
    }
    if (named) return t("locations.editor.errors.refused");
    return t(errorMessageKey(error));
  }

  /** Creates, changes or ends the share so it matches the form. */
  async function syncShare(campaignId: string, assetId: string, share: ContentShare | null): Promise<void> {
    const wanted = audienceOf(form);
    if (!wanted) {
      if (share) await revokeContentShare(campaignId, share.id);
      return;
    }
    if (!share) {
      await createContentShare(campaignId, assetId, wanted);
      return;
    }
    if (share.audience !== wanted.audience || !same([...share.recipientMemberIds].sort(), [...wanted.recipientMemberIds].sort())) {
      await updateContentShare(campaignId, share, wanted);
    }
  }

  /** Saves and returns the stored place, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullLocation | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    shareFailure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.place.value;
    const share = options.share.value;
    const changes = current ? changesOf(form, editing.base()) : null;

    const stored = await editing.submit(
      async () => {
        let place: FullLocation;
        if (!current) {
          place = (await createMutation.mutateAsync([campaignId, createBodyOf(form)])) as FullLocation;
        } else if (changes && Object.keys(changes).length > 0) {
          place = (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateLocationBody,
          ])) as unknown as FullLocation;
        } else {
          place = current;
        }
        // The place is stored now: a refused share must not send it again (a new place would be
        // created twice), so it is reported on its own and can be set again in the editor.
        try {
          await syncShare(campaignId, place.assetId, current ? share : null);
        } catch (error) {
          shareFailure.value = t(errorMessageKey(error));
        }
        return place;
      },
      {
        messageOf,
        reload: async () => {
          await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "content-shares") });
          if (current) await queryClient.invalidateQueries({ queryKey: editableLocationQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableLocationQuery(campaignId, stored.id).queryKey, stored);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "locations") }),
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

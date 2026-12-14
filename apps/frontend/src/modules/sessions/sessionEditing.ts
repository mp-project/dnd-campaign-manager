import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { timeZone } from "@/core/i18n/settings";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { createSession, type CreateSessionBody, type FullSession, type SessionMode, updateSession, type UpdateSessionBody } from "./api";
import { instantOfZonedInput, zonedInputOf } from "./model";
import { editableSessionQuery } from "./queries";

const NAME_MAX = 200;
const SUMMARY_MAX = 500;
const PLACE_MAX = 200;
const ANNOUNCEMENT_MAX = 10_000;
const AGENDA_MAX = 20_000;
const MESSAGE_MAX = 2_000;
const PREPARED_MAX = 30;
const PARTICIPANTS_MAX = 50;
const RECAP_MAX = 2_000;
const PROTOCOL_MAX = 50_000;

/** Times are kept as `datetime-local` values in the account's time zone (empty for none). */
export type SessionForm = {
  name: string;
  summary: string;
  startsAt: string;
  endsAt: string;
  mode: SessionMode;
  place: string;
  replyBy: string;
  participantIds: string[];
  announcement: string;
  agenda: string;
  invitationMessage: string;
  startSectionAssetId: string | null;
  preparedAssetIds: string[];
  /** Only for a played session (the editor shows them then): duration as hours and minutes typed. */
  playedHours: string;
  playedMinutes: string;
  attendeeIds: string[];
  recap: string;
  protocol: string;
  protocolShared: boolean;
};

export type SessionSection = "basics" | "participants" | "texts" | "preparation" | "played";

function sessionFormOf(session: FullSession, zone: string): SessionForm {
  return {
    name: session.name,
    summary: session.summary ?? "",
    startsAt: zonedInputOf(session.startsAt, zone),
    endsAt: zonedInputOf(session.endsAt, zone),
    mode: session.mode,
    place: session.place ?? "",
    replyBy: zonedInputOf(session.replyBy, zone),
    participantIds: [...session.participantIds],
    announcement: session.announcement,
    agenda: session.agenda,
    invitationMessage: session.invitationMessage ?? "",
    startSectionAssetId: session.startSectionAssetId,
    preparedAssetIds: [...session.preparedAssetIds],
    playedHours: session.playedMinutes ? String(Math.floor(session.playedMinutes / 60)) : "",
    playedMinutes: session.playedMinutes ? String(session.playedMinutes % 60) : "",
    attendeeIds: [...session.attendeeIds],
    recap: session.recap,
    protocol: session.protocol,
    protocolShared: session.protocolShared,
  };
}

/** A new session: next week at the usual evening hour, three hours, online, nobody invited yet. */
export function blankSessionForm(zone: string, now = new Date()): SessionForm {
  const day = zonedInputOf(new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString(), zone).slice(0, 10);
  return {
    name: "",
    summary: "",
    startsAt: `${day}T19:00`,
    endsAt: `${day}T22:00`,
    mode: "ONLINE",
    place: "",
    replyBy: "",
    participantIds: [],
    announcement: "",
    agenda: "",
    invitationMessage: "",
    startSectionAssetId: null,
    preparedAssetIds: [],
    playedHours: "",
    playedMinutes: "",
    attendeeIds: [],
    recap: "",
    protocol: "",
    protocolShared: false,
  };
}

const whole = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : value.trim() ? Number.NaN : 0);

/** The duration typed, in minutes: null when nothing is typed, NaN when it is no duration. */
export function playedMinutesOf(form: Pick<SessionForm, "playedHours" | "playedMinutes">): number | null {
  if (!form.playedHours.trim() && !form.playedMinutes.trim()) return null;
  const minutes = whole(form.playedMinutes);
  const total = whole(form.playedHours) * 60 + minutes;
  return Number.isInteger(total) && total >= 1 && total <= 1440 && minutes < 60 ? total : Number.NaN;
}

const trimmed = (value: string) => value.trim() || null;

/** The session's values as the API takes them; times as instants (null when empty or not a time). */
function valuesOf(form: SessionForm, zone: string) {
  return {
    name: form.name.trim(),
    summary: trimmed(form.summary),
    startsAt: instantOfZonedInput(form.startsAt, zone),
    endsAt: form.endsAt.trim() ? instantOfZonedInput(form.endsAt, zone) : null,
    mode: form.mode,
    place: trimmed(form.place),
    replyBy: form.replyBy.trim() ? instantOfZonedInput(form.replyBy, zone) : null,
    participantIds: form.participantIds,
    announcement: form.announcement,
    agenda: form.agenda,
    invitationMessage: trimmed(form.invitationMessage),
    startSectionAssetId: form.startSectionAssetId,
    preparedAssetIds: form.preparedAssetIds,
    playedMinutes: playedMinutesOf(form),
    attendeeIds: form.attendeeIds,
    recap: form.recap,
    protocol: form.protocol,
    protocolShared: form.protocolShared,
  };
}
type Values = ReturnType<typeof valuesOf>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function createBodyOf(form: SessionForm, zone: string): CreateSessionBody {
  // A new session is never played: its protocol fields aren't sent.
  const played = new Set(["playedMinutes", "attendeeIds", "recap", "protocol", "protocolShared"]);
  return Object.fromEntries(Object.entries(valuesOf(form, zone)).filter(([key, value]) => value !== null && !played.has(key))) as CreateSessionBody;
}

/** The fields an update sends: those whose value differs from what the form started from. */
export function changesOf(form: SessionForm, base: SessionForm, zone: string): Partial<Values> {
  const next = valuesOf(form, zone);
  const before = valuesOf(base, zone);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

/** Whether a change moves day, time or place, which the participants of an invited session may be told of. */
export function movesSchedule(changes: Partial<Values>): boolean {
  return ["startsAt", "endsAt", "mode", "place"].some((key) => key in changes);
}

export function sectionOf(path: string): SessionSection {
  if (path === "participantIds") return "participants";
  if (path === "announcement" || path === "agenda" || path === "invitationMessage") return "texts";
  if (path === "startSectionAssetId" || path === "preparedAssetIds") return "preparation";
  if (["playedMinutes", "attendeeIds", "recap", "protocol"].includes(path)) return "played";
  return "basics";
}

type Issue = { key: string; params?: Record<string, number> };

/** The API's rules for a session, as issues by field (`sessions.editor.errors.<key>`). */
export function checkSession(form: SessionForm, zone: string): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const tooLong = (value: string | null, max: number): Issue | null => ((value ?? "").length > max ? { key: "tooLong", params: { max } } : null);
  const values = valuesOf(form, zone);

  set("name", values.name ? tooLong(values.name, NAME_MAX) : { key: "nameRequired" });
  set("summary", tooLong(values.summary, SUMMARY_MAX));
  set("startsAt", values.startsAt ? null : { key: form.startsAt.trim() ? "time" : "required" });
  if (form.endsAt.trim() && !values.endsAt) set("endsAt", { key: "time" });
  if (form.replyBy.trim() && !values.replyBy) set("replyBy", { key: "time" });
  if (values.startsAt && values.endsAt && values.endsAt <= values.startsAt) set("endsAt", { key: "endBeforeStart" });
  if (values.startsAt && values.replyBy && values.replyBy > values.startsAt) set("replyBy", { key: "replyAfterStart" });
  set("place", tooLong(values.place, PLACE_MAX));
  if (form.participantIds.length > PARTICIPANTS_MAX) set("participantIds", { key: "tooMany", params: { max: PARTICIPANTS_MAX } });
  set("announcement", tooLong(values.announcement, ANNOUNCEMENT_MAX));
  set("agenda", tooLong(values.agenda, AGENDA_MAX));
  set("invitationMessage", tooLong(values.invitationMessage, MESSAGE_MAX));
  if (Number.isNaN(values.playedMinutes)) set("playedMinutes", { key: "duration" });
  set("recap", tooLong(values.recap, RECAP_MAX));
  set("protocol", tooLong(values.protocol, PROTOCOL_MAX));
  if (form.preparedAssetIds.length > PREPARED_MAX) set("preparedAssetIds", { key: "tooMany", params: { max: PREPARED_MAX } });
  return issues;
}

/** The codes the API gives at named content and participants. */
const FIELD_CODES = ["REFERENCE_MISSING", "REFERENCE_ARCHIVED"] as const;
const FIELDS = new Set<string>(["playedMinutes", "attendeeIds", "recap", "protocol", "name", "summary", "startsAt", "endsAt", "replyBy", "place", "participantIds", "announcement", "agenda", "invitationMessage", "startSectionAssetId", "preparedAssetIds"]);

/**
 * The editing of one session in the drawer: the form, the checks before sending, and saving
 * (create, or only the changed fields with both versions). For an invited session whose day, time
 * or place changes, `notice` says whether the participants are told and asked again.
 */
export function useSessionEditing(options: {
  campaignId: Ref<string | null>;
  session: Ref<FullSession | null>;
  key: () => unknown;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createSession>) => createSession(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateSession>) => updateSession(...args) });
  // The zone the form was filled in; a later change of the account's zone doesn't move typed times.
  const zone = timeZone.value;

  const editing = useVersionedForm<SessionForm>({
    stored: () => (options.session.value ? sessionFormOf(options.session.value, zone) : null),
    blank: () => blankSessionForm(zone),
    key: options.key,
    same,
  });
  const form = editing.form as SessionForm;
  /** For an invited session whose schedule moves: tell the participants, ask them again. */
  const notice = reactive({ inform: true, resetResponses: false });
  const errors = reactive<Record<string, string>>({});
  const markedValues = new Map<string, string>();
  const mark = (path: string, message: string) => {
    errors[path] = message;
    markedValues.set(path, JSON.stringify((form as Record<string, unknown>)[path]));
  };

  watch(
    () => JSON.stringify(form),
    () => {
      for (const [path, value] of markedValues) {
        if (JSON.stringify((form as Record<string, unknown>)[path]) === value) continue;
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
    for (const [path, issue] of checkSession(form, zone)) {
      // i18n-dynamic: sessions.editor.errors.*
      mark(path, t(`sessions.editor.errors.${issue.key}` as never, issue.params ?? {}));
    }
    return Object.keys(errors).length === 0;
  }

  /** Marks the fields the API names, else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    const details = error.details as { reason?: unknown; issues?: unknown } | unknown[] | null | undefined;
    if (!Array.isArray(details) && details?.reason === "notMember") {
      // Participants or, of a played session, those who were there: whichever list was changed.
      const base = editing.base();
      const participantsChanged = [...form.participantIds].sort().join() !== [...base.participantIds].sort().join();
      if (participantsChanged) mark("participantIds", t("sessions.editor.errors.notMember"));
      else mark("attendeeIds", t("sessions.errors.notMember"));
      return t("sessions.editor.errors.refused");
    }
    const issues = Array.isArray(details) ? details : Array.isArray(details?.issues) ? (details.issues as unknown[]) : [];
    let named = false;
    for (const issue of issues as Array<{ path?: unknown; instancePath?: unknown; code?: unknown }>) {
      const path =
        typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
      const field = path[0];
      if (!field || !FIELDS.has(field) || errors[field]) continue;
      const code = typeof issue.code === "string" ? issue.code : "";
      // i18n-dynamic: sessions.editor.errors.*
      mark(field, (FIELD_CODES as readonly string[]).includes(code) ? t(`sessions.editor.errors.${code}` as never) : t("sessions.editor.errors.rule"));
      named = true;
    }
    if (named) return t("sessions.editor.errors.refused");
    return t(errorMessageKey(error));
  }

  /** Whether saving now moves the schedule of an invited session (the editor then asks what to tell). */
  function movesInvited(): boolean {
    const current = options.session.value;
    return !!current && current.state === "INVITED" && movesSchedule(changesOf(form, editing.base(), zone));
  }

  /** Saves and returns the stored session, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullSession | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.session.value;
    const changes = current ? changesOf(form, editing.base(), zone) : null;
    const withNotice = current?.state === "INVITED" && changes && movesSchedule(changes);

    const stored = await editing.submit(
      async () => {
        if (!current) return (await createMutation.mutateAsync([campaignId, createBodyOf(form, zone)])) as FullSession;
        if (!changes || Object.keys(changes).length === 0) return current;
        return (await updateMutation.mutateAsync([
          campaignId,
          current.id,
          {
            ...changes,
            ...(withNotice ? { notice: { ...notice } } : {}),
            expectedVersion: current.version,
            expectedAssetVersion: current.assetVersion,
          } as UpdateSessionBody,
        ])) as unknown as FullSession;
      },
      {
        messageOf,
        reload: async () => {
          if (current) await queryClient.invalidateQueries({ queryKey: editableSessionQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableSessionQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "sessions") });
    return stored;
  }

  return {
    form,
    errors,
    notice,
    failure: editing.failure,
    conflict: editing.conflict,
    asked: editing.asked,
    busy: editing.busy,
    unsaved: editing.unsaved,
    keep: editing.keep,
    movesInvited,
    reset,
    save,
  };
}

import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref, type Ref } from "vue";
import type { RouteLocationRaw } from "vue-router";

import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";

import {
  answerSession,
  archiveSession,
  cancelSession,
  downloadSessionCalendar,
  inviteSession,
  remindSession,
  restoreSession,
  type SessionAnswer,
  type SessionListItem,
} from "./api";
import { useSessionErrorText } from "./errors";
import { answerCounts, canClose, isUpcoming } from "./model";

/** What the game master is asked to confirm. */
export type SessionQuestion = "invite" | "cancel" | "archive";

type FullItem = Extract<SessionListItem, { view: "FULL" }>;
type AnySession = Pick<SessionListItem, "id" | "name" | "number" | "state" | "startsAt" | "participantIds" | "answers"> & {
  view?: SessionListItem["view"];
} &
  Partial<Pick<FullItem, "version" | "assetVersion" | "status">>;

/**
 * What can be done with a session, shared by the list, the dialog and the letters: answering,
 * the calendar file, and for game master and editors inviting, reminding, calling off, archiving and
 * restoring. Inviting, calling off and archiving are asked first (`asking`, shown by
 * `SessionConfirmDialog`); each result is a toast, and the campaign's sessions load again.
 */
export function useSessionActions(campaignId: Ref<string | null> | (() => string | null)) {
  const { t } = useAppI18n();
  const toast = useToast();
  const errorText = useSessionErrorText();
  const queryClient = useQueryClient();
  const { can } = useCan();
  const idOf = () => (typeof campaignId === "function" ? campaignId() : campaignId.value);

  const busy = ref(false);
  const asking = ref<{ question: SessionQuestion; session: AnySession } | null>(null);
  /** The session being closed as played (`SessionCloseDialog`). */
  const closing = ref<FullItem | null>(null);
  /** The session being started at the game table (`SessionStartDialog`). */
  const starting = ref<FullItem | null>(null);
  /** The text sent with the invitation (only asked when inviting). */
  const message = ref("");

  async function refresh(): Promise<void> {
    const id = idOf();
    if (id) await queryClient.invalidateQueries({ queryKey: campaignKey(id, "sessions") });
  }

  /** Runs one action; an error is a toast. Returns whether it worked. */
  async function run(work: (id: string) => Promise<void>): Promise<boolean> {
    const id = idOf();
    if (!id || busy.value) return false;
    busy.value = true;
    try {
      await work(id);
      return true;
    } catch (error) {
      toast.show(errorText(error), { tone: "danger" });
      return false;
    } finally {
      busy.value = false;
      await refresh();
    }
  }

  function ask(question: SessionQuestion, session: AnySession): void {
    message.value = "";
    asking.value = { question, session };
  }

  async function restore(session: AnySession, assetVersion: number): Promise<void> {
    await run(async (id) => {
      await restoreSession(id, session.id, assetVersion);
      toast.show(t("sessions.toast.restored", { name: session.name }));
    });
  }

  /** Does what `asking` asks; the dialog stays open (busy) until the answer. */
  async function confirm(): Promise<void> {
    const current = asking.value;
    if (!current) return;
    const { question, session } = current;
    const done = await run(async (id) => {
      if (question === "invite" && session.version !== undefined) {
        const text = message.value.trim();
        await inviteSession(id, session.id, session.version, text ? text : undefined);
        toast.show(t("sessions.toast.invited", { count: session.participantIds.length }));
      } else if (question === "cancel" && session.version !== undefined) {
        await cancelSession(id, session.id, session.version);
        toast.show(t(session.state === "INVITED" ? "sessions.toast.cancelledTold" : "sessions.toast.cancelled", { name: session.name }));
      } else if (question === "archive" && session.assetVersion !== undefined) {
        const archived = await archiveSession(id, session.id, session.assetVersion);
        toast.show(t("sessions.toast.archived", { name: session.name }), {
          action: { label: t("common.actions.undo"), run: () => restore(session, archived.assetVersion) },
        });
      }
    });
    if (done) asking.value = null;
  }

  async function remind(session: AnySession): Promise<void> {
    await run(async (id) => {
      const answer = await remindSession(id, session.id);
      toast.show(t("sessions.toast.reminded", { count: answer.userIds.length }));
    });
  }

  async function answer(session: AnySession, response: SessionAnswer): Promise<boolean> {
    return run(async (id) => {
      await answerSession(id, session.id, response);
      // i18n-dynamic: sessions.toast.answered.*
      toast.show(t(`sessions.toast.answered.${response}`, { number: session.number }));
    });
  }

  async function download(session: AnySession): Promise<void> {
    const id = idOf();
    if (!id) return;
    try {
      await downloadSessionCalendar(id, session.id, session.number);
    } catch (error) {
      toast.show(errorText(error), { tone: "danger" });
    }
  }

  /** The menu of a session for game master and editors (`edit` where its editor opens, `table` the game table). */
  function menu(session: AnySession, options: { edit?: RouteLocationRaw; view?: RouteLocationRaw; table?: RouteLocationRaw; writable: boolean }): DropdownItem[] {
    const items: DropdownItem[] = [
      ...(options.view ? [{ label: t("sessions.actions.view"), icon: "aktion-ansehen" as const, to: options.view }] : []),
      { label: t("sessions.actions.calendar"), icon: "ui-calendar", action: () => void download(session) },
    ];
    if (!options.writable || session.version === undefined) return items;
    if (session.status === "ARCHIVED") {
      return can("sessions.restore") && session.assetVersion !== undefined
        ? [...items, { label: t("sessions.actions.restore"), icon: "ui-refresh", action: () => void restore(session, session.assetVersion as number) }]
        : items;
    }
    const upcoming = isUpcoming(session);
    const open = answerCounts(session).OPEN;
    return [
      ...(options.table && can("gameTable.run") && session.state === "RUNNING"
        ? [{ label: t("game-table.run.open"), icon: "nav-spielbrett" as const, to: options.table }]
        : []),
      ...(can("gameTable.run") && (session.state === "DRAFT" || session.state === "INVITED") && session.view === "FULL"
        ? [{ label: t("game-table.run.start"), icon: "ui-play" as const, action: () => (starting.value = session as FullItem) }]
        : []),
      ...items,
      ...(can("sessions.update") && session.state !== "CANCELLED" && options.edit
        ? [{ label: t("sessions.actions.edit"), icon: "aktion-bearbeiten" as const, to: options.edit }]
        : []),
      ...(can("sessions.close") && canClose(session) && session.view === "FULL"
        ? [{ label: t("sessions.actions.close"), icon: "ui-check-circle" as const, action: () => (closing.value = session as FullItem) }]
        : []),
      ...(can("sessions.invite") && session.state === "DRAFT" && upcoming && session.participantIds.length > 0
        ? [{ label: t("sessions.actions.invite"), icon: "ui-mail" as const, action: () => ask("invite", session) }]
        : []),
      ...(can("sessions.invite") && session.state === "INVITED" && upcoming && open > 0
        ? [{ label: t("sessions.actions.remind", { count: open }), icon: "aktion-benachrichtigungen" as const, action: () => void remind(session) }]
        : []),
      ...(can("sessions.invite") && !["CANCELLED", "PLAYED", "RUNNING"].includes(session.state)
        ? [{ divider: true } as const, { label: t("sessions.actions.cancel"), icon: "aktion-schliessen" as const, danger: true, action: () => ask("cancel", session) }]
        : []),
      ...(can("sessions.delete") && session.state !== "RUNNING"
        ? [{ label: t("sessions.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => ask("archive", session) }]
        : []),
    ];
  }

  /** Closes the question without doing it (not while it runs). */
  function dismiss(): void {
    if (!busy.value) asking.value = null;
  }
  function setMessage(text: string): void {
    message.value = text;
  }

  return { busy, asking, closing, starting, message, ask, dismiss, setMessage, confirm, remind, answer, download, restore, menu, open: computed(() => asking.value !== null) };
}

export type SessionActions = ReturnType<typeof useSessionActions>;

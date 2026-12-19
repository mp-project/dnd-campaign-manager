import type { QueryClient } from "@tanstack/vue-query";
import { defineAsyncComponent } from "vue";

import { campaignKey, meKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import type { LetterSubject } from "@/core/letters";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listSessions } from "./api";
import { sessionQuery } from "./queries";

/** Loads the campaign's sessions again after a realtime message about them or a scene they name. */
const reloadSessions: RealtimeHandler["invalidate"] = async (message, queryClient) => {
  await queryClient.invalidateQueries({ queryKey: meKey("sessions") });
  if (message.campaignId) await queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "sessions") });
};

const list = () => import("./views/SessionsView.vue");
const detail = () => import("./views/SessionDetailView.vue");
const byAsset = () => import("./views/SessionByAssetView.vue");
const editor = () => import("./views/SessionEditorView.vue");

/**
 * A session letter shows once the session is loaded fresh (it may have moved or been called off
 * since); a session the reader no longer reads still shows the letter, saying so.
 */
async function prepareSession(letter: LetterSubject, queryClient: QueryClient): Promise<unknown> {
  if (!letter.campaignId || !letter.subjectId) return null;
  const query = sessionQuery(letter.campaignId, letter.subjectId);
  await queryClient.invalidateQueries({ queryKey: query.queryKey });
  return queryClient.fetchQuery(query);
}
const sessionLetter = defineAsyncComponent(() => import("./components/SessionLetter.vue"));
const sessionLetterPicture = defineAsyncComponent(() => import("./components/SessionLetterPicture.vue"));
const sessionLetterAnswer = defineAsyncComponent(() => import("./components/SessionLetterAnswer.vue"));

/**
 * Game evenings of the campaign. Game master and editors: `/k/<campaign>/sessions` (section "Spiel",
 * after the characters), planned in the editor drawer (`…/neu`, `…/:session/bearbeiten`); players:
 * `/k/<campaign>/spiel/sessions` (the sessions they are invited to, answered right there). A session
 * opens in the dialog at `…/:session` (letters and mails link there); `…/inhalt/:asset` opens a search
 * hit. Letters of invitations, moves, cancellations and reminders show the session with the answer.
 */
export const sessionsModule = defineFrontendModule({
  name: "sessions",
  routes: {
    campaign: [
      {
        path: "sessions",
        name: "campaign-sessions",
        component: list,
        meta: { nav: "campaign-sessions" },
        children: [
          { path: "neu", name: "campaign-sessions-new", component: editor },
          { path: ":session", name: "campaign-sessions-session", component: detail },
          { path: ":session/bearbeiten", name: "campaign-sessions-edit", component: editor },
        ],
      },
      { path: "sessions/inhalt/:asset", name: "campaign-sessions-asset", component: byAsset, meta: { nav: "campaign-sessions" } },
    ],
    player: [
      {
        path: "sessions",
        name: "player-sessions",
        component: list,
        meta: { nav: "player-sessions" },
        children: [{ path: ":session", name: "player-sessions-session", component: detail }],
      },
      { path: "sessions/inhalt/:asset", name: "player-sessions-asset", component: byAsset, meta: { nav: "player-sessions" } },
    ],
  },
  nav: [
    {
      id: "campaign-sessions",
      area: "campaign",
      section: "play",
      label: "sessions.nav.sessions",
      icon: "nav-sessions",
      route: "campaign-sessions",
      order: 20,
      permission: "sessions.read",
    },
    {
      id: "player-sessions",
      area: "player",
      section: "play",
      label: "sessions.nav.sessions",
      mobileLabel: "sessions.nav.sessions",
      icon: "nav-sessions",
      route: "player-sessions",
      order: 25,
      permission: "sessions.read",
    },
  ],
  search: [
    {
      id: "campaign-sessions",
      kind: "page",
      label: "sessions.search.page",
      keywords: "sessions.search.pageKeywords",
      icon: "nav-sessions",
      route: "campaign-sessions",
      area: "campaign",
      permission: "sessions.read",
    },
    {
      id: "campaign-session-create",
      kind: "action",
      label: "sessions.create",
      keywords: "sessions.search.createKeywords",
      icon: "nav-sessions",
      route: "campaign-sessions-new",
      area: "campaign",
      permission: "sessions.create",
    },
  ],
  content: [
    {
      id: "sessions",
      assetType: "SESSION",
      label: "sessions.nav.sessions",
      icon: "nav-sessions",
      routes: { campaign: "campaign-sessions-asset", player: "player-sessions-asset" },
      view: defineContentView({
        resource: "sessions",
        find: async (campaignId, assetId) => (await listSessions(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/SessionContent.vue")),
        idProp: "sessionId",
      }),
    },
  ],
  letters: ["SESSION_INVITATION", "SESSION_RESCHEDULED", "SESSION_CANCELLED", "SESSION_REMINDER"].map((kind) => ({
    kind,
    prepare: prepareSession,
    component: sessionLetter,
    picture: sessionLetterPicture,
    ...(kind === "SESSION_CANCELLED" ? {} : { answer: sessionLetterAnswer }),
  })),
  realtime: [
    // A session changed (or an answer, or a scene it names); the message names none.
    { resource: "sessions", invalidate: reloadSessions },
  ],
});

import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";
import type { listMySessions } from "@/modules/sessions/api";
import { mySessionsQuery } from "@/modules/sessions/queries";

const reloadTable: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "game-table") }) : undefined;

const reloadBoard: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "game-board") }) : undefined;

/** What decides what the players' board shows: the board itself, whether a session runs, what was revealed. */
const BOARD_RESOURCES = ["board", "sessions", "content-shares"] as const;

/** What decides the table's scene, ways and group besides the table itself. */
const RESOURCES = ["game-table", "sessions", "storylines", "campaign-state", "quests", "reputation", "characters", "locations", "content-shares"] as const;

/**
 * The running session of a campaign. Game master and editors: the game table at
 * `/k/<campaign>/spieltisch`, a page of its own without the app's navigation (`layouts/TableShell`).
 * Sessions are started, followed and ended from here, from the sessions' pages and from the
 * campaign's overview (`SessionRunBar`); while one runs, the top bars lead back to it. Players: the
 * board at `/k/<campaign>/spiel/spielbrett` with what the game master shows; its presentation
 * (`…/spielbrett/praesentation`) fills a window of its own, for a second screen at the table.
 */
export const gameTableModule = defineFrontendModule({
  name: "game-table",
  routes: {
    table: [
      {
        path: "",
        name: "game-table",
        components: {
          default: () => import("./views/GameTableView.vue"),
          head: () => import("./components/TableHead.vue"),
        },
        meta: { nav: "campaign-game-table" },
      },
    ],
    player: [
      { path: "spielbrett", name: "player-board", component: () => import("./views/BoardView.vue"), meta: { nav: "player-board" } },
      {
        path: "spielbrett/praesentation",
        name: "player-board-presentation",
        component: () => import("./views/BoardView.vue"),
        meta: { nav: "player-board", presentation: true },
      },
    ],
  },
  shell: { header: defineAsyncComponent(() => import("./components/RunningSessionButton.vue")) },
  nav: [
    {
      id: "campaign-game-table",
      area: "campaign",
      section: "play",
      label: "game-table.nav.table",
      icon: "nav-spielbrett",
      route: "game-table",
      order: 22,
      mobile: { instead: "campaign-sessions", during: "running-session" },
      permission: "gameTable.run",
    },
    {
      id: "player-board",
      area: "player",
      section: "start",
      label: "game-table.nav.board",
      icon: "nav-spielbrett",
      route: "player-board",
      order: 12,
      permission: "gameTable.readBoard",
    },
  ],
  features: [
    {
      id: "running-session",
      query: () => mySessionsQuery,
      enabled: (sessions: Awaited<ReturnType<typeof listMySessions>>, campaignId) =>
        sessions.upcoming.some((session) => session.state === "RUNNING" && session.manages && session.campaign.id === campaignId),
    },
  ],
  search: [
    {
      id: "campaign-game-table",
      kind: "page",
      label: "game-table.nav.table",
      keywords: "game-table.search.keywords",
      icon: "nav-spielbrett",
      route: "game-table",
      area: "campaign",
      permission: "gameTable.run",
    },
  ],
  realtime: [
    ...RESOURCES.map((resource) => ({ resource, invalidate: reloadTable })),
    ...BOARD_RESOURCES.map((resource) => ({ resource, invalidate: reloadBoard })),
  ],
});

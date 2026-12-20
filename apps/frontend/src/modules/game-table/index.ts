import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

const reloadTable: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "game-table") }) : undefined;

/** What decides the table's scene, ways and group besides the table itself. */
const RESOURCES = ["game-table", "sessions", "storylines", "campaign-state", "quests", "reputation", "characters", "locations"] as const;

/**
 * The running session of a campaign, game master and editors only: the game table at
 * `/k/<campaign>/spieltisch`, a page of its own without the app's navigation (`layouts/TableShell`).
 * Sessions are started, followed and ended from here, from the sessions' pages and from the
 * campaign's overview (`SessionRunBar`); while one runs, the top bars lead back to it.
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
      permission: "gameTable.run",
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
  realtime: RESOURCES.map((resource) => ({ resource, invalidate: reloadTable })),
});

import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

const chronicle = () => import("./views/ChronicleView.vue");

/**
 * What happened in a campaign: entries the game recorded (quests, encounters, rewards, reveals …)
 * and those the game master writes, by session. Game master and editors: `/k/<campaign>/chronik`
 * (section "Spiel", after the sessions); players: `/k/<campaign>/spiel/chronik`. A session's dialog
 * shows the entries of that session (`SessionChronicle`).
 */
export const chronicleModule = defineFrontendModule({
  name: "chronicle",
  routes: {
    campaign: [{ path: "chronik", name: "campaign-chronicle", component: chronicle, meta: { nav: "campaign-chronicle" } }],
    player: [{ path: "chronik", name: "player-chronicle", component: chronicle, meta: { nav: "player-chronicle" } }],
  },
  nav: [
    {
      id: "campaign-chronicle",
      area: "campaign",
      section: "play",
      label: "chronicle.nav.chronicle",
      icon: "ui-hourglass",
      route: "campaign-chronicle",
      order: 25,
      permission: "chronicle.read",
    },
    {
      id: "player-chronicle",
      area: "player",
      section: "play",
      label: "chronicle.nav.chronicle",
      icon: "ui-hourglass",
      route: "player-chronicle",
      order: 27,
      permission: "chronicle.read",
    },
  ],
  search: [
    {
      id: "campaign-chronicle",
      kind: "page",
      label: "chronicle.search.page",
      keywords: "chronicle.search.pageKeywords",
      icon: "ui-hourglass",
      route: "campaign-chronicle",
      area: "campaign",
      permission: "chronicle.read",
    },
    {
      id: "player-chronicle",
      kind: "page",
      label: "chronicle.search.page",
      keywords: "chronicle.search.pageKeywords",
      icon: "ui-hourglass",
      route: "player-chronicle",
      area: "player",
      permission: "chronicle.read",
    },
  ],
  realtime: [
    // An entry was written, changed or recorded; the message names none.
    {
      resource: "chronicle",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "chronicle") }) : undefined,
    },
  ],
});

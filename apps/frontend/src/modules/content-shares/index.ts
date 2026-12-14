import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

/**
 * Shares reveal story content (places, persons, factions, quests, encounters, monsters) to players.
 * The content's editor sets who sees it, its list shows it. Players find everything revealed to
 * them on one page, "Entdeckungen" (`/k/<campaign>/spiel/entdeckungen`, `?art=` filters by kind);
 * the story modules' own player pages keep their addresses for links but leave the navigation.
 * Modules whose player lists depend on shares listen to `content-shares` themselves.
 */
export const contentSharesModule = defineFrontendModule({
  name: "content-shares",
  routes: {
    player: [
      {
        path: "entdeckungen",
        name: "player-discoveries",
        component: () => import("./views/DiscoveriesView.vue"),
        meta: { nav: "player-discoveries" },
      },
    ],
  },
  nav: [
    {
      id: "player-discoveries",
      area: "player",
      section: "start",
      label: "common.nav.discoveries",
      mobileLabel: "content-shares.nav.discovered",
      icon: "nav-entdeckungen",
      route: "player-discoveries",
      order: 15,
      permission: "contentShares.read",
    },
  ],
  realtime: [
    {
      resource: "content-shares",
      invalidate: (message, queryClient) =>
        message.campaignId
          ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "content-shares") })
          : undefined,
    },
  ],
});

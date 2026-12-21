import { defineAsyncComponent } from "vue";

import { defineFrontendModule } from "@/core/modules";

/**
 * Campaigns: the dashboard with the account's campaigns and the overview of one campaign, for the
 * game master and in the player view. Creating, settings and members follow.
 */
export const campaignsModule = defineFrontendModule({
  name: "campaigns",
  shell: { header: defineAsyncComponent(() => import("./components/SupportNotice.vue")) },
  routes: {
    account: [
      {
        path: "dashboard",
        name: "dashboard",
        component: () => import("./views/DashboardView.vue"),
        meta: { nav: "dashboard" },
      },
    ],
    campaign: [
      {
        path: "",
        name: "campaign-overview",
        component: () => import("./views/CampaignOverviewView.vue"),
        meta: { nav: "campaign-overview" },
        children: [
          {
            // Inviting right from the party card, without going to the sharing page.
            path: "einladen",
            name: "campaign-overview-invite",
            component: () => import("@/modules/campaign-invitations/views/InviteView.vue"),
            meta: { nav: "campaign-overview" },
          },
        ],
      },
    ],
    player: [
      {
        path: "",
        name: "player-overview",
        component: () => import("./views/PlayerOverviewView.vue"),
        meta: { nav: "player-overview" },
      },
    ],
  },
  letters: [{ kind: "CAMPAIGN_DELETED", component: defineAsyncComponent(() => import("./components/CampaignDeletedLetter.vue")) }],
  search: [
    {
      id: "campaign-create",
      kind: "action",
      label: "campaigns.search.create",
      keywords: "campaigns.search.createKeywords",
      icon: "aktion-hinzufuegen",
      route: "dashboard",
      query: { neu: "1" },
      area: "account",
      permission: "campaigns.create",
    },
  ],
  nav: [
    { id: "dashboard", area: "account", label: "campaigns.nav.dashboard", icon: "nav-dashboard", route: "dashboard", order: 10 },
    {
      id: "campaign-overview",
      area: "campaign",
      section: "start",
      label: "campaigns.nav.overview",
      icon: "nav-uebersicht",
      route: "campaign-overview",
      order: 10,
    },
    {
      id: "player-overview",
      area: "player",
      section: "start",
      label: "campaigns.nav.overview",
      mobileLabel: "campaigns.nav.overview",
      icon: "nav-uebersicht",
      route: "player-overview",
      order: 10,
    },
  ],
});

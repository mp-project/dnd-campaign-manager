import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

import type { CampaignSettings } from "./api";
import { settingsQuery } from "./queries";

/**
 * Campaign settings (`/k/<campaign>/einstellungen`, game master): general (name, description, game
 * state, archiving) and the table rules. Players read the table rules in the player view
 * (`/k/<campaign>/spiel/tischregeln`). Player rights (sharing notes), the reputation (on/off) and the group encounters are planned for are tabs of their own. Further sections come with the modules that use them.
 */
export const campaignSettingsModule = defineFrontendModule({
  name: "campaign-settings",
  routes: {
    campaign: [
      {
        path: "einstellungen",
        component: () => import("./views/SettingsView.vue"),
        meta: { nav: "campaign-settings" },
        children: [
          { path: "", name: "campaign-settings", redirect: { name: "campaign-settings-general" } },
          { path: "allgemein", name: "campaign-settings-general", component: () => import("./views/GeneralTab.vue") },
          {
            path: "tischregeln",
            name: "campaign-settings-table-rules",
            component: () => import("./views/TableRulesTab.vue"),
          },
          {
            path: "spielerrechte",
            name: "campaign-settings-player-rights",
            component: () => import("./views/PlayerRightsTab.vue"),
          },
          {
            path: "ruf",
            name: "campaign-settings-reputation",
            component: () => import("./views/ReputationTab.vue"),
          },
          {
            path: "gruppe",
            name: "campaign-settings-party",
            component: () => import("./views/PartyTab.vue"),
          },
          {
            path: "fortschritt",
            name: "campaign-settings-progression",
            component: () => import("./views/ProgressionTab.vue"),
          },
        ],
      },
    ],
    player: [
      {
        path: "tischregeln",
        name: "player-table-rules",
        component: () => import("./views/TableRulesView.vue"),
        meta: { nav: "player-table-rules" },
      },
    ],
  },
  search: [
    {
      id: "campaign-table-rules",
      kind: "page",
      label: "campaign-settings.search.tableRules",
      keywords: "campaign-settings.search.tableRulesKeywords",
      icon: "orig-buch",
      route: "campaign-settings-table-rules",
      area: "campaign",
      permission: "campaignSettings.update",
    },
    {
      id: "campaign-player-rights",
      kind: "page",
      label: "campaign-settings.search.playerRights",
      keywords: "campaign-settings.search.playerRightsKeywords",
      icon: "ui-key",
      route: "campaign-settings-player-rights",
      area: "campaign",
      permission: "campaignSettings.update",
    },
    {
      id: "campaign-reputation-setting",
      kind: "page",
      label: "campaign-settings.search.reputation",
      keywords: "campaign-settings.search.reputationKeywords",
      icon: "ui-scale",
      route: "campaign-settings-reputation",
      area: "campaign",
      permission: "campaignSettings.update",
    },
    {
      id: "campaign-party-setting",
      kind: "page",
      label: "campaign-settings.search.party",
      keywords: "campaign-settings.search.partyKeywords",
      icon: "ui-users",
      route: "campaign-settings-party",
      area: "campaign",
      permission: "campaignSettings.update",
    },
    {
      id: "campaign-progression-setting",
      kind: "page",
      label: "campaign-settings.search.progression",
      keywords: "campaign-settings.search.progressionKeywords",
      icon: "ui-star",
      route: "campaign-settings-progression",
      area: "campaign",
      permission: "campaignSettings.update",
    },
    {
      id: "campaign-archive",
      kind: "action",
      label: "campaign-settings.search.archive",
      icon: "orig-truhe",
      route: "campaign-settings-general",
      area: "campaign",
      permission: "campaigns.archive",
    },
  ],
  nav: [
    {
      id: "campaign-settings",
      area: "campaign",
      section: "manage",
      label: "campaign-settings.nav.settings",
      icon: "nav-einstellungen",
      route: "campaign-settings",
      order: 20,
      permission: "campaignSettings.update",
    },
    {
      id: "player-table-rules",
      area: "player",
      label: "campaign-settings.nav.tableRules",
      icon: "orig-buch",
      route: "player-table-rules",
      order: 80,
    },
  ],
  features: [
    // The group's reputation (Welt › Ruf), off unless the game master switches it on.
    { id: "reputation", query: settingsQuery, enabled: (settings: CampaignSettings) => settings.reputation.enabled },
  ],
  realtime: [
    {
      // The game master changed the settings every member reads.
      resource: "campaign-settings",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "settings") }) : undefined,
    },
  ],
});

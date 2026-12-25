import { defineAsyncComponent } from "vue";

import { defineFrontendModule } from "@/core/modules";

/**
 * The official content (`/offiziell`, administrators only), in tabs: „Inhalte“ (each ruleset's
 * workbench, a campaign every administrator keeps official content of every kind in), „Kampagnen“
 * (official campaigns, `…/kampagnen/neu` creates one), „Pakete“ (official marketplace packages,
 * offered to new campaigns or not; `…/pakete/erzeugen` makes them from official content) and „Regelwerke“ (`…/regelwerke/neu`; a ruleset's page
 * `…/regelwerke/:ruleset` shows what changed since the newest version, releases one and keeps the
 * ruleset). Workbenches and official campaigns show `WorkbenchNotice` in the top bar.
 */
export const officialModule = defineFrontendModule({
  name: "official",
  routes: {
    account: [
      {
        path: "offiziell",
        component: () => import("./views/OfficialView.vue"),
        meta: { nav: "official" },
        children: [
          { path: "", name: "official", component: () => import("./views/OfficialContentsTab.vue") },
          {
            path: "kampagnen",
            name: "official-campaigns",
            component: () => import("./views/OfficialCampaignsTab.vue"),
            children: [{ path: "neu", name: "official-campaign-new", component: () => import("./views/OfficialCampaignCreateView.vue") }],
          },
          {
            path: "pakete",
            name: "official-packages",
            component: () => import("./views/OfficialPackagesTab.vue"),
            children: [{ path: "erzeugen", name: "official-packages-generate", component: () => import("./views/OfficialPackagesGenerateView.vue") }],
          },
          {
            path: "regelwerke",
            name: "official-rulesets",
            component: () => import("./views/OfficialRulesetsTab.vue"),
            children: [{ path: "neu", name: "official-ruleset-new", component: () => import("./views/RulesetCreateView.vue") }],
          },
        ],
      },
      {
        path: "offiziell/regelwerke/:ruleset",
        name: "official-ruleset",
        component: () => import("./views/OfficialRulesetView.vue"),
        meta: { nav: "official" },
      },
    ],
  },
  nav: [
    { id: "official", area: "account", label: "official.nav", icon: "nav-inhalte", route: "official", order: 17, permission: "official.manage" },
  ],
  shell: { header: defineAsyncComponent(() => import("./components/WorkbenchNotice.vue")) },
  search: [
    {
      id: "official",
      kind: "page",
      label: "official.search.page",
      keywords: "official.search.keywords",
      icon: "nav-inhalte",
      route: "official",
      area: "account",
      permission: "official.manage",
    },
  ],
});

import { defineAsyncComponent } from "vue";

import { defineFrontendModule } from "@/core/modules";

/**
 * The official content (`/offiziell`, administrators only): rulesets with their workbench (a
 * campaign every administrator keeps the official rule content and monsters in, with the app's
 * editors) and the official versions released from it, which new campaigns take and campaigns
 * holding an older one are offered. A ruleset's page (`/offiziell/:ruleset`) shows what changed
 * since the newest version, releases one and keeps the ruleset; `…/neu` creates a ruleset.
 */
export const officialModule = defineFrontendModule({
  name: "official",
  routes: {
    account: [
      {
        path: "offiziell",
        name: "official",
        component: () => import("./views/OfficialView.vue"),
        meta: { nav: "official" },
        children: [{ path: "neu", name: "official-ruleset-new", component: () => import("./views/RulesetCreateView.vue") }],
      },
      {
        path: "offiziell/:ruleset",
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

import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

/** Loads the reputation again after a realtime message about it or a subject's name. */
const reloadReputation: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "reputation") }) : undefined;

/**
 * The group's reputation with factions, persons and regions (game master and editors, only while
 * the campaign keeps it, setting "Ruf"): `/k/<campaign>/welt/ruf`, an account in the dialog at
 * `…/:account`.
 */
export const reputationModule = defineFrontendModule({
  name: "reputation",
  routes: {
    campaign: [
      {
        path: "welt/ruf",
        name: "campaign-reputation",
        component: () => import("./views/ReputationView.vue"),
        meta: { nav: "campaign-reputation" },
        children: [{ path: ":account", name: "campaign-reputation-account", component: () => import("./views/ReputationAccountView.vue") }],
      },
    ],
  },
  nav: [
    {
      id: "campaign-reputation",
      area: "campaign",
      section: "world",
      label: "reputation.nav.reputation",
      icon: "ui-scale",
      route: "campaign-reputation",
      order: 50,
      permission: "reputation.read",
      feature: "reputation",
    },
  ],
  search: [
    {
      id: "campaign-reputation",
      kind: "page",
      label: "reputation.search.page",
      keywords: "reputation.search.pageKeywords",
      icon: "ui-scale",
      route: "campaign-reputation",
      area: "campaign",
      permission: "reputation.read",
      feature: "reputation",
    },
  ],
  realtime: [
    // An account or change, or the name of a faction, person or place with an account; the message names none.
    { resource: "reputation", invalidate: reloadReputation },
    // Switching the reputation on or off changes whether its routes answer.
    { resource: "campaign-settings", invalidate: reloadReputation },
  ],
});

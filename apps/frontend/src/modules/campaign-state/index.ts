import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

const flags = () => import("./views/FlagsView.vue");

/**
 * The state of a campaign's game that isn't content; for now its story flags ("Story-Merker"),
 * which storylines name in conditions and effects. Game master and editors only: the flags page
 * `/k/<campaign>/abenteuer/merker` (after "Encounter" in "Abenteuer").
 */
export const campaignStateModule = defineFrontendModule({
  name: "campaign-state",
  routes: {
    campaign: [{ path: "abenteuer/merker", name: "campaign-flags", component: flags, meta: { nav: "campaign-flags" } }],
  },
  nav: [
    {
      id: "campaign-flags",
      area: "campaign",
      section: "adventure",
      label: "campaign-state.nav.flags",
      icon: "ui-flag",
      route: "campaign-flags",
      order: 30,
      permission: "campaignState.read",
    },
  ],
  search: [
    {
      id: "campaign-flags",
      kind: "page",
      label: "campaign-state.search.page",
      keywords: "campaign-state.search.pageKeywords",
      icon: "ui-flag",
      route: "campaign-flags",
      area: "campaign",
      permission: "campaignState.read",
    },
  ],
  realtime: [
    {
      resource: "campaign-state",
      invalidate: (message, queryClient) =>
        message.campaignId
          ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "campaign-state") })
          : undefined,
    },
  ],
});

import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listEncounters } from "./api";

/** Loads the campaign's encounters again after a realtime message about them or what they name. */
const reloadEncounters: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "encounters") }) : undefined;

const list = () => import("./views/EncountersView.vue");
const detail = () => import("./views/EncounterDetailView.vue");
const byAsset = () => import("./views/EncounterByAssetView.vue");
const editor = () => import("./views/EncounterEditorView.vue");

/**
 * Encounters of the campaign. Game master and editors: `/k/<campaign>/abenteuer/encounter` (after
 * "Quests"); players: `/k/<campaign>/spiel/encounter` (the encounters shared with them, their frame
 * only). An encounter opens in the dialog at `…/:encounter`; `…/inhalt/:asset` opens a search hit.
 * Game master and editors write encounters in the editor drawer (`…/neu`, `…/:encounter/bearbeiten`).
 */
export const encountersModule = defineFrontendModule({
  name: "encounters",
  routes: {
    campaign: [
      {
        path: "abenteuer/encounter",
        name: "campaign-encounters",
        component: list,
        meta: { nav: "campaign-encounters" },
        children: [
          { path: "neu", name: "campaign-encounters-new", component: editor },
          { path: ":encounter", name: "campaign-encounters-encounter", component: detail },
          { path: ":encounter/bearbeiten", name: "campaign-encounters-edit", component: editor },
        ],
      },
      { path: "abenteuer/encounter/inhalt/:asset", name: "campaign-encounters-asset", component: byAsset, meta: { nav: "campaign-encounters" } },
    ],
    player: [
      {
        path: "encounter",
        name: "player-encounters",
        component: list,
        meta: { nav: "player-encounters" },
        children: [{ path: ":encounter", name: "player-encounters-encounter", component: detail }],
      },
      { path: "encounter/inhalt/:asset", name: "player-encounters-asset", component: byAsset, meta: { nav: "player-encounters" } },
    ],
  },
  nav: [
    {
      id: "campaign-encounters",
      area: "campaign",
      section: "adventure",
      label: "encounters.nav.encounters",
      icon: "nav-encounter",
      route: "campaign-encounters",
      order: 20,
      permission: "encounters.read",
    },
    {
      id: "player-encounters",
      area: "player",
      section: "discoveries",
      label: "encounters.nav.encounters",
      icon: "nav-encounter",
      route: "player-encounters",
      order: 33,
      permission: "encounters.read",
    },
  ],
  search: [
    {
      id: "campaign-encounters",
      kind: "page",
      label: "encounters.search.page",
      keywords: "encounters.search.pageKeywords",
      icon: "nav-encounter",
      route: "campaign-encounters",
      area: "campaign",
      permission: "encounters.read",
    },
  ],
  content: [
    {
      id: "encounters",
      assetType: "ENCOUNTER",
      label: "encounters.nav.encounters",
      icon: "nav-encounter",
      routes: { campaign: "campaign-encounters-asset", player: "player-encounters-asset" },
      view: defineContentView({
        resource: "encounters",
        find: async (campaignId, assetId) => (await listEncounters(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/EncounterContent.vue")),
        idProp: "encounterId",
      }),
    },
  ],
  realtime: [
    // An encounter changed, or a place, person, monster or item it names; the message names none.
    { resource: "encounters", invalidate: reloadEncounters },
    // A share changed: players may read other encounters now, and what they name.
    { resource: "content-shares", invalidate: reloadEncounters },
    // The campaign's group changed, and with it the difficulty of encounters without their own.
    { resource: "campaign-settings", invalidate: reloadEncounters },
  ],
});

import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listFactions } from "./api";

/** Loads the campaign's factions again after a realtime message about them or what they name. */
const reloadFactions: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "factions") }) : undefined;

const list = () => import("./views/FactionsView.vue");
const detail = () => import("./views/FactionDetailView.vue");
const byAsset = () => import("./views/FactionByAssetView.vue");
const editor = () => import("./views/FactionEditorView.vue");

/**
 * Factions of the campaign (guards, orders, guilds …). Game master and editors:
 * `/k/<campaign>/welt/fraktionen`; players: `/k/<campaign>/spiel/fraktionen` (the factions shared
 * with them). A faction opens in the dialog at `…/:faction`; `…/inhalt/:asset` opens a search hit. Game
 * master and editors write factions in the editor drawer (`…/neu`, `…/:faction/bearbeiten`).
 */
export const factionsModule = defineFrontendModule({
  name: "factions",
  routes: {
    campaign: [
      {
        path: "welt/fraktionen",
        name: "campaign-factions",
        component: list,
        meta: { nav: "campaign-factions" },
        children: [
          { path: "neu", name: "campaign-factions-new", component: editor },
          { path: ":faction", name: "campaign-factions-faction", component: detail },
          { path: ":faction/bearbeiten", name: "campaign-factions-edit", component: editor },
        ],
      },
      {
        path: "welt/fraktionen/inhalt/:asset",
        name: "campaign-factions-asset",
        component: byAsset,
        meta: { nav: "campaign-factions" },
      },
    ],
    player: [
      {
        path: "fraktionen",
        name: "player-factions",
        component: list,
        meta: { nav: "player-factions" },
        children: [{ path: ":faction", name: "player-factions-faction", component: detail }],
      },
      { path: "fraktionen/inhalt/:asset", name: "player-factions-asset", component: byAsset, meta: { nav: "player-factions" } },
    ],
  },
  nav: [
    {
      id: "campaign-factions",
      area: "campaign",
      section: "world",
      label: "factions.nav.factions",
      icon: "nav-fraktionen",
      route: "campaign-factions",
      order: 30,
      permission: "factions.read",
    },
    {
      id: "player-factions",
      area: "player",
      section: "discoveries",
      label: "factions.nav.factions",
      icon: "nav-fraktionen",
      route: "player-factions",
      order: 37,
      permission: "factions.read",
    },
  ],
  search: [
    {
      id: "campaign-factions",
      kind: "page",
      label: "factions.search.page",
      keywords: "factions.search.pageKeywords",
      icon: "nav-fraktionen",
      route: "campaign-factions",
      area: "campaign",
      permission: "factions.read",
    },
  ],
  content: [
    {
      id: "factions",
      assetType: "FACTION",
      label: "factions.nav.factions",
      icon: "nav-fraktionen",
      routes: { campaign: "campaign-factions-asset", player: "player-factions-asset" },
      view: defineContentView({
        resource: "factions",
        find: async (campaignId, assetId) => (await listFactions(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/FactionContent.vue")),
        idProp: "factionId",
      }),
    },
  ],
  realtime: [
    // A faction, a membership or a relationship changed, or a person or place it names; the message names none.
    { resource: "factions", invalidate: reloadFactions },
    // A share changed: players may read other factions now, and the places, persons and factions named with them.
    { resource: "content-shares", invalidate: reloadFactions },
  ],
});

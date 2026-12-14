import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { listLocations } from "./api";

const list = () => import("./views/LocationsView.vue");
const detail = () => import("./views/LocationDetailView.vue");
const byAsset = () => import("./views/LocationByAssetView.vue");
const editor = () => import("./views/LocationEditorView.vue");
const atlas = () => import("./views/LocationAtlasView.vue");
const board = () => import("./views/LocationBoardView.vue");

/**
 * Places of the campaign (worlds, regions, cities … rooms) as a tree. Game master and editors:
 * `/k/<campaign>/welt/orte`; players: `/k/<campaign>/spiel/orte` (the places shared with them). A
 * place opens in the dialog at `…/:location`; `…/inhalt/:asset` opens a search hit. Places are
 * written in the editor drawer (`…/neu`, `?in=` for one inside another, `…/:location/bearbeiten`).
 * `…/atlas` shows the map of a place with the places inside as pins (moved by game master and
 * editors, read by players); `…/board` (game master and editors) lays them out as cards.
 */
export const locationsModule = defineFrontendModule({
  name: "locations",
  routes: {
    campaign: [
      {
        path: "welt/orte",
        name: "campaign-locations",
        component: list,
        meta: { nav: "campaign-locations" },
        children: [
          { path: "neu", name: "campaign-locations-new", component: editor },
          { path: ":location/bearbeiten", name: "campaign-locations-edit", component: editor },
          { path: ":location", name: "campaign-locations-location", component: detail },
        ],
      },
      { path: "welt/orte/atlas", name: "campaign-locations-atlas", component: atlas, meta: { nav: "campaign-locations" } },
      { path: "welt/orte/board", name: "campaign-locations-board", component: board, meta: { nav: "campaign-locations" } },
      { path: "welt/orte/inhalt/:asset", name: "campaign-locations-asset", component: byAsset, meta: { nav: "campaign-locations" } },
    ],
    player: [
      {
        path: "orte",
        name: "player-locations",
        component: list,
        meta: { nav: "player-locations" },
        children: [{ path: ":location", name: "player-locations-location", component: detail }],
      },
      { path: "orte/atlas", name: "player-locations-atlas", component: atlas, meta: { nav: "player-locations" } },
      { path: "orte/inhalt/:asset", name: "player-locations-asset", component: byAsset, meta: { nav: "player-locations" } },
    ],
  },
  nav: [
    {
      id: "campaign-locations",
      area: "campaign",
      section: "world",
      label: "locations.nav.locations",
      icon: "nav-orte",
      route: "campaign-locations",
      order: 10,
      permission: "locations.read",
    },
    {
      id: "player-locations",
      area: "player",
      section: "discoveries",
      label: "locations.nav.locations",
      icon: "nav-orte",
      route: "player-locations",
      order: 30,
      permission: "locations.read",
    },
  ],
  search: [
    {
      id: "campaign-location-create",
      kind: "action",
      label: "locations.create",
      keywords: "locations.search.createKeywords",
      icon: "nav-orte",
      route: "campaign-locations-new",
      area: "campaign",
      permission: "locations.create",
    },
    {
      id: "campaign-locations",
      kind: "page",
      label: "locations.search.page",
      keywords: "locations.search.pageKeywords",
      icon: "nav-orte",
      route: "campaign-locations",
      area: "campaign",
      permission: "locations.read",
    },
  ],
  content: [
    {
      id: "locations",
      assetType: "LOCATION",
      label: "locations.nav.locations",
      icon: "nav-orte",
      routes: { campaign: "campaign-locations-asset", player: "player-locations-asset" },
      view: defineContentView({
        resource: "locations",
        find: async (campaignId, assetId) => (await listLocations(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/LocationContent.vue")),
        idProp: "locationId",
      }),
    },
  ],
  realtime: [
    {
      // A place changed; the message names none, because what players read depends on shares.
      resource: "locations",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "locations") }) : undefined,
    },
    {
      // A share changed: players may read other places now, and the paths and ways change with them.
      resource: "content-shares",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "locations") }) : undefined,
    },
  ],
});

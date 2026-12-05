import { defineFrontendModule } from "@/core/modules";

const list = () => import("./views/ItemsView.vue");
const detail = () => import("./views/ItemDetailView.vue");
const byAsset = () => import("./views/ItemByAssetView.vue");

/**
 * Items of the campaign's catalog. Game master and editors: `/k/<campaign>/kompendium/gegenstaende`
 * (release, copy, archive); players: `/k/<campaign>/spiel/kompendium/gegenstaende` (what they may
 * read). An item opens in the dialog at `…/:item`; `…/inhalt/:asset` opens a search hit. The editor
 * and the instances follow (plan 3.1).
 */
export const itemsModule = defineFrontendModule({
  name: "items",
  routes: {
    campaign: [
      {
        path: "kompendium/gegenstaende",
        name: "campaign-items",
        component: list,
        meta: { nav: "campaign-items" },
        children: [{ path: ":item", name: "campaign-items-item", component: detail }],
      },
      { path: "kompendium/gegenstaende/inhalt/:asset", name: "campaign-items-asset", component: byAsset, meta: { nav: "campaign-items" } },
    ],
    player: [
      {
        path: "kompendium/gegenstaende",
        name: "player-items",
        component: list,
        meta: { nav: "player-items" },
        children: [{ path: ":item", name: "player-items-item", component: detail }],
      },
      { path: "kompendium/gegenstaende/inhalt/:asset", name: "player-items-asset", component: byAsset, meta: { nav: "player-items" } },
    ],
  },
  nav: [
    {
      id: "campaign-items",
      area: "campaign",
      section: "compendium",
      label: "items.nav.items",
      icon: "nav-gegenstaende",
      route: "campaign-items",
      order: 10,
      permission: "items.read",
    },
    {
      id: "player-items",
      area: "player",
      label: "items.nav.items",
      icon: "nav-gegenstaende",
      route: "player-items",
      order: 50,
      permission: "items.read",
    },
  ],
  search: [
    {
      id: "campaign-items",
      kind: "page",
      label: "items.search.page",
      keywords: "items.search.pageKeywords",
      icon: "nav-gegenstaende",
      route: "campaign-items",
      area: "campaign",
      permission: "items.read",
    },
  ],
  content: [
    {
      id: "items",
      assetType: "ITEM",
      label: "items.nav.items",
      icon: "nav-gegenstaende",
      routes: { campaign: "campaign-items-asset", player: "player-items-asset" },
    },
  ],
});

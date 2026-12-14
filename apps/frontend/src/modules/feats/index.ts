import { defineAsyncComponent } from "vue";
import { importRoute } from "@/modules/import-export/importEntry";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { listFeatCatalog } from "./api";

const list = () => import("./views/FeatsView.vue");
const detail = () => import("./views/FeatDetailView.vue");
const byAsset = () => import("./views/FeatByAssetView.vue");
const editor = () => import("./views/FeatEditorView.vue");

/**
 * Feats of the campaign's catalog. Game master and editors: `/k/<campaign>/kompendium/talente`
 * (release, copy, archive); players: `/k/<campaign>/spiel/kompendium/talente` (what they may read).
 * A feat opens in the dialog at `…/:feat`; `…/inhalt/:asset` opens a search hit. Own feats are
 * written in the editor drawer (`…/neu`, `…/:feat/bearbeiten`).
 */
export const featsModule = defineFrontendModule({
  name: "feats",
  routes: {
    campaign: [
      {
        path: "kompendium/talente",
        name: "campaign-feats",
        component: list,
        meta: { nav: "campaign-feats" },
        children: [
          importRoute("feats"),
          { path: "neu", name: "campaign-feats-new", component: editor },
          { path: ":feat/bearbeiten", name: "campaign-feats-edit", component: editor },
          { path: ":feat", name: "campaign-feats-feat", component: detail },
        ],
      },
      { path: "kompendium/talente/inhalt/:asset", name: "campaign-feats-asset", component: byAsset, meta: { nav: "campaign-feats" } },
    ],
    player: [
      {
        path: "kompendium/talente",
        name: "player-feats",
        component: list,
        meta: { nav: "player-feats" },
        children: [{ path: ":feat", name: "player-feats-feat", component: detail }],
      },
      { path: "kompendium/talente/inhalt/:asset", name: "player-feats-asset", component: byAsset, meta: { nav: "player-feats" } },
    ],
  },
  nav: [
    {
      id: "campaign-feats",
      area: "campaign",
      section: "compendium",
      label: "feats.nav.feats",
      icon: "nav-talente",
      route: "campaign-feats",
      order: 60,
      permission: "feats.read",
    },
    {
      id: "player-feats",
      area: "player",
      section: "compendium",
      label: "feats.nav.feats",
      icon: "nav-talente",
      route: "player-feats",
      order: 54,
      permission: "feats.read",
    },
  ],
  search: [
    {
      id: "campaign-feat-create",
      kind: "action",
      label: "feats.create",
      keywords: "feats.search.createKeywords",
      icon: "nav-talente",
      route: "campaign-feats-new",
      area: "campaign",
      permission: "feats.create",
    },
    {
      id: "campaign-feats",
      kind: "page",
      label: "feats.search.page",
      keywords: "feats.search.pageKeywords",
      icon: "nav-talente",
      route: "campaign-feats",
      area: "campaign",
      permission: "feats.read",
    },
  ],
  content: [
    {
      id: "feats",
      assetType: "FEAT",
      label: "feats.nav.feats",
      icon: "nav-talente",
      routes: { campaign: "campaign-feats-asset", player: "player-feats-asset" },
      view: defineContentView({
        resource: "feats",
        find: async (campaignId, assetId) => (await listFeatCatalog(campaignId, { assetId, limit: 1 })).data[0],
        body: defineAsyncComponent(() => import("./components/FeatContent.vue")),
        idProp: "featId",
      }),
    },
  ],
  realtime: [
    {
      // A feat changed; the message names none, because what players see depends on releases.
      resource: "feats",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "feats") }) : undefined,
    },
  ],
});

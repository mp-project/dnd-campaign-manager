import { defineAsyncComponent } from "vue";
import { importRoute } from "@/modules/import-export/importEntry";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { listBackgroundCatalog } from "./api";

const list = () => import("./views/BackgroundsView.vue");
const detail = () => import("./views/BackgroundDetailView.vue");
const byAsset = () => import("./views/BackgroundByAssetView.vue");
const editor = () => import("./views/BackgroundEditorView.vue");

/**
 * Backgrounds of the campaign's catalog. Game master and editors:
 * `/k/<campaign>/kompendium/hintergruende` (release, copy, archive); players:
 * `/k/<campaign>/spiel/kompendium/hintergruende` (what they may read). A background opens in the
 * dialog at `…/:background`; `…/inhalt/:asset` opens a search hit. Own backgrounds are written in
 * the editor drawer (`…/neu`, `…/:background/bearbeiten`).
 */
export const backgroundsModule = defineFrontendModule({
  name: "backgrounds",
  routes: {
    campaign: [
      {
        path: "kompendium/hintergruende",
        name: "campaign-backgrounds",
        component: list,
        meta: { nav: "campaign-backgrounds" },
        children: [
          importRoute("backgrounds"),
          { path: "neu", name: "campaign-backgrounds-new", component: editor },
          { path: ":background/bearbeiten", name: "campaign-backgrounds-edit", component: editor },
          { path: ":background", name: "campaign-backgrounds-background", component: detail },
        ],
      },
      { path: "kompendium/hintergruende/inhalt/:asset", name: "campaign-backgrounds-asset", component: byAsset, meta: { nav: "campaign-backgrounds" } },
    ],
    player: [
      {
        path: "kompendium/hintergruende",
        name: "player-backgrounds",
        component: list,
        meta: { nav: "player-backgrounds" },
        children: [{ path: ":background", name: "player-backgrounds-background", component: detail }],
      },
      { path: "kompendium/hintergruende/inhalt/:asset", name: "player-backgrounds-asset", component: byAsset, meta: { nav: "player-backgrounds" } },
    ],
  },
  nav: [
    {
      id: "campaign-backgrounds",
      area: "campaign",
      section: "compendium",
      label: "backgrounds.nav.backgrounds",
      icon: "nav-hintergruende",
      route: "campaign-backgrounds",
      order: 50,
      permission: "backgrounds.read",
    },
    {
      id: "player-backgrounds",
      area: "player",
      section: "compendium",
      label: "backgrounds.nav.backgrounds",
      icon: "nav-hintergruende",
      route: "player-backgrounds",
      order: 53,
      permission: "backgrounds.read",
    },
  ],
  search: [
    {
      id: "campaign-background-create",
      kind: "action",
      label: "backgrounds.create",
      keywords: "backgrounds.search.createKeywords",
      icon: "nav-hintergruende",
      route: "campaign-backgrounds-new",
      area: "campaign",
      permission: "backgrounds.create",
    },
    {
      id: "campaign-backgrounds",
      kind: "page",
      label: "backgrounds.search.page",
      keywords: "backgrounds.search.pageKeywords",
      icon: "nav-hintergruende",
      route: "campaign-backgrounds",
      area: "campaign",
      permission: "backgrounds.read",
    },
  ],
  content: [
    {
      id: "backgrounds",
      assetType: "BACKGROUND",
      label: "backgrounds.nav.backgrounds",
      icon: "nav-hintergruende",
      routes: { campaign: "campaign-backgrounds-asset", player: "player-backgrounds-asset" },
      view: defineContentView({
        resource: "backgrounds",
        find: async (campaignId, assetId) => (await listBackgroundCatalog(campaignId, { assetId, limit: 1 })).data[0],
        body: defineAsyncComponent(() => import("./components/BackgroundContent.vue")),
        idProp: "backgroundId",
      }),
    },
  ],
  realtime: [
    {
      // A background changed; the message names none, because what players see depends on releases.
      resource: "backgrounds",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "backgrounds") }) : undefined,
    },
  ],
});

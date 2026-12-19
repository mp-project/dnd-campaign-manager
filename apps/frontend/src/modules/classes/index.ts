import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { listCatalogSubclasses, listClassCatalog } from "./api";

const list = () => import("./views/ClassesView.vue");
const detail = () => import("./views/ClassDetailView.vue");
const byAsset = () => import("./views/ClassByAssetView.vue");
const editor = () => import("./views/ClassEditorView.vue");
const subclassEditor = () => import("./views/SubclassEditorView.vue");

/**
 * Classes of the campaign's catalog with their subclasses. Game master and editors:
 * `/k/<campaign>/kompendium/klassen` (release, copy with subclasses, archive, own classes in the
 * editor drawer at `…/neu` and `…/:class/bearbeiten`); players:
 * `/k/<campaign>/spiel/kompendium/klassen` (what they may read). A class opens in the dialog at
 * `…/:class`; `…/inhalt/:asset` opens a search hit. Subclasses are managed in the class dialog and
 * written in their own drawer (`…/:class/unterklassen/neu`, `…/:class/unterklassen/:subclass/bearbeiten`);
 * a subclass opens as a short overview (`SUBCLASS` content view).
 */
export const classesModule = defineFrontendModule({
  name: "classes",
  routes: {
    campaign: [
      {
        path: "kompendium/klassen",
        name: "campaign-classes",
        component: list,
        meta: { nav: "campaign-classes" },
        children: [
          { path: "neu", name: "campaign-classes-new", component: editor },
          { path: ":class/bearbeiten", name: "campaign-classes-edit", component: editor },
          { path: ":class/unterklassen/neu", name: "campaign-classes-subclass-new", component: subclassEditor },
          { path: ":class/unterklassen/:subclass/bearbeiten", name: "campaign-classes-subclass-edit", component: subclassEditor },
          { path: ":class", name: "campaign-classes-class", component: detail },
        ],
      },
      { path: "kompendium/klassen/inhalt/:asset", name: "campaign-classes-asset", component: byAsset, meta: { nav: "campaign-classes" } },
    ],
    player: [
      {
        path: "kompendium/klassen",
        name: "player-classes",
        component: list,
        meta: { nav: "player-classes" },
        children: [{ path: ":class", name: "player-classes-class", component: detail }],
      },
      { path: "kompendium/klassen/inhalt/:asset", name: "player-classes-asset", component: byAsset, meta: { nav: "player-classes" } },
    ],
  },
  nav: [
    {
      id: "campaign-classes",
      area: "campaign",
      section: "compendium",
      label: "classes.nav.classes",
      icon: "nav-klassen",
      route: "campaign-classes",
      order: 30,
      permission: "classes.read",
    },
    {
      id: "player-classes",
      area: "player",
      section: "compendium",
      label: "classes.nav.classes",
      icon: "nav-klassen",
      route: "player-classes",
      order: 51.5,
      permission: "classes.read",
    },
  ],
  search: [
    {
      id: "campaign-classes",
      kind: "page",
      label: "classes.search.page",
      keywords: "classes.search.pageKeywords",
      icon: "nav-klassen",
      route: "campaign-classes",
      area: "campaign",
      permission: "classes.read",
    },
  ],
  content: [
    {
      id: "classes",
      assetType: "CLASS",
      label: "classes.nav.classes",
      icon: "nav-klassen",
      routes: { campaign: "campaign-classes-asset", player: "player-classes-asset" },
      view: defineContentView({
        resource: "classes",
        find: async (campaignId, assetId) => (await listClassCatalog(campaignId, { assetId, limit: 1 })).data[0],
        body: defineAsyncComponent(() => import("./components/ClassContent.vue")),
        idProp: "classId",
        width: "760px",
      }),
    },
    {
      // Subclasses belong to their class and have no page of their own: they open as a short overview.
      id: "subclasses",
      assetType: "SUBCLASS",
      label: "classes.subclasses.kind",
      icon: "nav-klassen",
      routes: {},
      view: defineContentView({
        resource: "classes",
        find: async (campaignId, assetId) => {
          const subclass = (await listCatalogSubclasses(campaignId, { assetId, limit: 1 })).data[0];
          return subclass && { ...subclass, routeIds: { class: subclass.classId } };
        },
        body: defineAsyncComponent(() => import("./components/SubclassContent.vue")),
        idProp: "subclassId",
        width: "640px",
      }),
    },
  ],
  realtime: [
    {
      // A class or subclass changed; the message names none, because what players see depends on releases.
      resource: "classes",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "classes") }) : undefined,
    },
  ],
});

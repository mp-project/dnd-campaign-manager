import { defineAsyncComponent } from "vue";
import { importRoute } from "@/modules/import-export/importEntry";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { listSpellCatalog } from "./api";

const list = () => import("./views/SpellsView.vue");
const detail = () => import("./views/SpellDetailView.vue");
const byAsset = () => import("./views/SpellByAssetView.vue");
const editor = () => import("./views/SpellEditorView.vue");
const lists = () => import("./views/SpellListsView.vue");
const listDetail = () => import("./views/SpellListDetailView.vue");
const listEditor = () => import("./views/SpellListEditorView.vue");

/**
 * Spells of the campaign's catalog. Game master and editors: `/k/<campaign>/kompendium/zauber`
 * (release, copy, archive); players: `/k/<campaign>/spiel/kompendium/zauber` (what they may read).
 * A spell opens in the dialog at `…/:spell`; `…/inhalt/:asset` opens a search hit. Own spells are
 * written in the editor drawer (`…/neu`, `…/:spell/bearbeiten`). The tab "Zauberlisten"
 * (`…/zauber/listen`) shows the lists, own ones written in their own drawer (`…/listen/neu`,
 * `…/listen/:list/bearbeiten`), a list opens at `…/listen/:list`.
 */
export const spellsModule = defineFrontendModule({
  name: "spells",
  routes: {
    campaign: [
      {
        path: "kompendium/zauber",
        name: "campaign-spells",
        component: list,
        meta: { nav: "campaign-spells" },
        children: [
          importRoute("spells"),
          { path: "neu", name: "campaign-spells-new", component: editor },
          { path: ":spell/bearbeiten", name: "campaign-spells-edit", component: editor },
          { path: ":spell", name: "campaign-spells-spell", component: detail },
        ],
      },
      {
        path: "kompendium/zauber/listen",
        name: "campaign-spell-lists",
        component: lists,
        meta: { nav: "campaign-spells" },
        children: [
          importRoute("spell-lists"),
          { path: "neu", name: "campaign-spell-lists-new", component: listEditor },
          { path: ":list/bearbeiten", name: "campaign-spell-lists-edit", component: listEditor },
          { path: ":list", name: "campaign-spell-lists-list", component: listDetail },
        ],
      },
      { path: "kompendium/zauber/inhalt/:asset", name: "campaign-spells-asset", component: byAsset, meta: { nav: "campaign-spells" } },
    ],
    player: [
      {
        path: "kompendium/zauber",
        name: "player-spells",
        component: list,
        meta: { nav: "player-spells" },
        children: [{ path: ":spell", name: "player-spells-spell", component: detail }],
      },
      {
        path: "kompendium/zauber/listen",
        name: "player-spell-lists",
        component: lists,
        meta: { nav: "player-spells" },
        children: [{ path: ":list", name: "player-spell-lists-list", component: listDetail }],
      },
      { path: "kompendium/zauber/inhalt/:asset", name: "player-spells-asset", component: byAsset, meta: { nav: "player-spells" } },
    ],
  },
  nav: [
    {
      id: "campaign-spells",
      area: "campaign",
      section: "compendium",
      label: "spells.nav.spells",
      icon: "nav-zauber",
      route: "campaign-spells",
      order: 20,
      permission: "spells.read",
    },
    {
      id: "player-spells",
      area: "player",
      section: "compendium",
      label: "spells.nav.spells",
      icon: "nav-zauber",
      route: "player-spells",
      order: 51,
      permission: "spells.read",
    },
  ],
  search: [
    {
      id: "campaign-spell-create",
      kind: "action",
      label: "spells.create",
      keywords: "spells.search.createKeywords",
      icon: "nav-zauber",
      route: "campaign-spells-new",
      area: "campaign",
      permission: "spells.create",
    },
    {
      id: "campaign-spell-list-create",
      kind: "action",
      label: "spells.lists.create",
      keywords: "spells.lists.createKeywords",
      icon: "orig-buch",
      route: "campaign-spell-lists-new",
      area: "campaign",
      permission: "spells.create",
    },
    {
      id: "campaign-spells",
      kind: "page",
      label: "spells.search.page",
      keywords: "spells.search.pageKeywords",
      icon: "nav-zauber",
      route: "campaign-spells",
      area: "campaign",
      permission: "spells.read",
    },
  ],
  content: [
    {
      id: "spells",
      assetType: "SPELL",
      label: "spells.nav.spells",
      icon: "nav-zauber",
      routes: { campaign: "campaign-spells-asset", player: "player-spells-asset" },
      view: defineContentView({
        resource: "spells",
        find: async (campaignId, assetId) => (await listSpellCatalog(campaignId, { assetId, limit: 1 })).data[0],
        body: defineAsyncComponent(() => import("./components/SpellContent.vue")),
        idProp: "spellId",
      }),
    },
  ],
  realtime: [
    {
      // A spell or list changed; the message names none, because what players see depends on releases.
      resource: "spells",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "spells") }) : undefined,
    },
  ],
});

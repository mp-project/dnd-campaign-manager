import { defineFrontendModule } from "@/core/modules";

const list = () => import("./views/SpellsView.vue");
const detail = () => import("./views/SpellDetailView.vue");
const byAsset = () => import("./views/SpellByAssetView.vue");
const editor = () => import("./views/SpellEditorView.vue");

/**
 * Spells of the campaign's catalog. Game master and editors: `/k/<campaign>/kompendium/zauber`
 * (release, copy, archive); players: `/k/<campaign>/spiel/kompendium/zauber` (what they may read).
 * A spell opens in the dialog at `…/:spell`; `…/inhalt/:asset` opens a search hit. Own spells are
 * written in the editor drawer (`…/neu`, `…/:spell/bearbeiten`); spell lists follow (plan 3.2).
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
          { path: "neu", name: "campaign-spells-new", component: editor },
          { path: ":spell/bearbeiten", name: "campaign-spells-edit", component: editor },
          { path: ":spell", name: "campaign-spells-spell", component: detail },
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
    },
  ],
});

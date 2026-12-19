import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { listCatalogSpeciesVariants, listSpeciesCatalog } from "./api";

const list = () => import("./views/SpeciesView.vue");
const detail = () => import("./views/SpeciesDetailView.vue");
const byAsset = () => import("./views/SpeciesByAssetView.vue");
const editor = () => import("./views/SpeciesEditorView.vue");
const variantEditor = () => import("./views/VariantEditorView.vue");

/**
 * Species of the campaign's catalog with their variants. Game master and editors:
 * `/k/<campaign>/kompendium/spezies` (release, copy, archive); players:
 * `/k/<campaign>/spiel/kompendium/spezies` (what they may read). A species opens in the dialog at
 * `…/:species`; `…/inhalt/:asset` opens a search hit. Own species are written in the editor drawer
 * (`…/neu`, `…/:species/bearbeiten`), their variants in their own drawer (`…/:species/varianten/neu`,
 * `…/:species/varianten/:variant/bearbeiten`), opened from the species dialog.
 */
export const speciesModule = defineFrontendModule({
  name: "species",
  routes: {
    campaign: [
      {
        path: "kompendium/spezies",
        name: "campaign-species",
        component: list,
        meta: { nav: "campaign-species" },
        children: [
          { path: "neu", name: "campaign-species-new", component: editor },
          { path: ":species/bearbeiten", name: "campaign-species-edit", component: editor },
          { path: ":species/varianten/neu", name: "campaign-species-variant-new", component: variantEditor },
          { path: ":species/varianten/:variant/bearbeiten", name: "campaign-species-variant-edit", component: variantEditor },
          { path: ":species", name: "campaign-species-species", component: detail },
        ],
      },
      { path: "kompendium/spezies/inhalt/:asset", name: "campaign-species-asset", component: byAsset, meta: { nav: "campaign-species" } },
    ],
    player: [
      {
        path: "kompendium/spezies",
        name: "player-species",
        component: list,
        meta: { nav: "player-species" },
        children: [{ path: ":species", name: "player-species-species", component: detail }],
      },
      { path: "kompendium/spezies/inhalt/:asset", name: "player-species-asset", component: byAsset, meta: { nav: "player-species" } },
    ],
  },
  nav: [
    {
      id: "campaign-species",
      area: "campaign",
      section: "compendium",
      label: "species.nav.species",
      icon: "nav-spezies",
      route: "campaign-species",
      order: 40,
      permission: "species.read",
    },
    {
      id: "player-species",
      area: "player",
      section: "compendium",
      label: "species.nav.species",
      icon: "nav-spezies",
      route: "player-species",
      order: 52,
      permission: "species.read",
    },
  ],
  search: [
    {
      id: "campaign-species-create",
      kind: "action",
      label: "species.create",
      keywords: "species.search.createKeywords",
      icon: "nav-spezies",
      route: "campaign-species-new",
      area: "campaign",
      permission: "species.create",
    },
    {
      id: "campaign-species",
      kind: "page",
      label: "species.search.page",
      keywords: "species.search.pageKeywords",
      icon: "nav-spezies",
      route: "campaign-species",
      area: "campaign",
      permission: "species.read",
    },
  ],
  content: [
    {
      id: "species",
      assetType: "SPECIES",
      label: "species.nav.species",
      icon: "nav-spezies",
      routes: { campaign: "campaign-species-asset", player: "player-species-asset" },
      view: defineContentView({
        resource: "species",
        find: async (campaignId, assetId) => (await listSpeciesCatalog(campaignId, { assetId, limit: 1 })).data[0],
        body: defineAsyncComponent(() => import("./components/SpeciesContent.vue")),
        idProp: "speciesId",
      }),
    },
    {
      // Variants belong to their species and have no page of their own: they open as a short overview.
      id: "species-variant",
      assetType: "SPECIES_VARIANT",
      label: "species.variants.kind",
      icon: "nav-spezies",
      routes: {},
      view: defineContentView({
        resource: "species",
        find: async (campaignId, assetId) => {
          const species = (await listSpeciesCatalog(campaignId, { variantAssetId: assetId, limit: 1 })).data[0];
          if (!species) return null;
          const variant = (await listCatalogSpeciesVariants(campaignId, species.id)).data.find((entry) => entry.assetId === assetId);
          return { id: assetId, routeIds: { species: species.id, ...(variant ? { variant: variant.id } : {}) } };
        },
        body: defineAsyncComponent(() => import("./components/VariantContent.vue")),
        idProp: "variantAssetId",
        width: "560px",
      }),
    },
  ],
  realtime: [
    {
      // A species or variant changed; the message names none, because what players see depends on releases.
      resource: "species",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "species") }) : undefined,
    },
  ],
});

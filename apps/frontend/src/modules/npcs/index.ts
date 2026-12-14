import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listNpcs } from "./api";

/** Loads the campaign's persons again after a realtime message about them or what they name. */
const reloadPersons: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "npcs") }) : undefined;

const list = () => import("./views/NpcsView.vue");
const detail = () => import("./views/NpcDetailView.vue");
const byAsset = () => import("./views/NpcByAssetView.vue");
const editor = () => import("./views/NpcEditorView.vue");

/**
 * Persons of the campaign (non-player characters) as a list or as cards. Game master and editors:
 * `/k/<campaign>/welt/personen`; players: `/k/<campaign>/spiel/personen` (the persons shared with
 * them). A person opens in the dialog at `…/:npc`; `…/inhalt/:asset` opens a search hit. Persons are
 * written in the editor drawer (`…/neu`, `…/:npc/bearbeiten`).
 */
export const npcsModule = defineFrontendModule({
  name: "npcs",
  routes: {
    campaign: [
      {
        path: "welt/personen",
        name: "campaign-npcs",
        component: list,
        meta: { nav: "campaign-npcs" },
        children: [
          { path: "neu", name: "campaign-npcs-new", component: editor },
          { path: ":npc", name: "campaign-npcs-npc", component: detail },
          { path: ":npc/bearbeiten", name: "campaign-npcs-edit", component: editor },
        ],
      },
      { path: "welt/personen/inhalt/:asset", name: "campaign-npcs-asset", component: byAsset, meta: { nav: "campaign-npcs" } },
    ],
    player: [
      {
        path: "personen",
        name: "player-npcs",
        component: list,
        meta: { nav: "player-npcs" },
        children: [{ path: ":npc", name: "player-npcs-npc", component: detail }],
      },
      { path: "personen/inhalt/:asset", name: "player-npcs-asset", component: byAsset, meta: { nav: "player-npcs" } },
    ],
  },
  nav: [
    {
      id: "campaign-npcs",
      area: "campaign",
      section: "world",
      label: "npcs.nav.npcs",
      icon: "nav-personen",
      route: "campaign-npcs",
      order: 20,
      permission: "npcs.read",
    },
    {
      id: "player-npcs",
      area: "player",
      section: "discoveries",
      label: "npcs.nav.npcs",
      icon: "nav-personen",
      route: "player-npcs",
      order: 35,
      permission: "npcs.read",
    },
  ],
  search: [
    {
      id: "campaign-npc-create",
      kind: "action",
      label: "npcs.create",
      keywords: "npcs.search.createKeywords",
      icon: "nav-personen",
      route: "campaign-npcs-new",
      area: "campaign",
      permission: "npcs.create",
    },
    {
      id: "campaign-npcs",
      kind: "page",
      label: "npcs.search.page",
      keywords: "npcs.search.pageKeywords",
      icon: "nav-personen",
      route: "campaign-npcs",
      area: "campaign",
      permission: "npcs.read",
    },
  ],
  content: [
    {
      id: "npcs",
      assetType: "NPC",
      label: "npcs.nav.npcs",
      icon: "nav-personen",
      routes: { campaign: "campaign-npcs-asset", player: "player-npcs-asset" },
      view: defineContentView({
        resource: "npcs",
        find: async (campaignId, assetId) => (await listNpcs(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/NpcContent.vue")),
        idProp: "npcId",
      }),
    },
  ],
  realtime: [
    // A person or a relationship changed; the message names none, because what players read depends on shares.
    { resource: "npcs", invalidate: reloadPersons },
    // A share changed: players may read other persons now, and the species, places and relationships named with them.
    { resource: "content-shares", invalidate: reloadPersons },
    // A renamed or archived place or species shows in the persons naming it.
    { resource: "locations", invalidate: reloadPersons },
    { resource: "species", invalidate: reloadPersons },
  ],
});

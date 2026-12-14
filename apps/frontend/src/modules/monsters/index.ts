import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listMonsters } from "./api";

/** Loads the campaign's monsters again after a realtime message about them or what they name. */
const reloadMonsters: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "monsters") }) : undefined;

const list = () => import("./views/MonstersView.vue");
const detail = () => import("./views/MonsterDetailView.vue");
const byAsset = () => import("./views/MonsterByAssetView.vue");
const editor = () => import("./views/MonsterEditorView.vue");

/**
 * Monsters of the campaign with their stat blocks. Game master and editors:
 * `/k/<campaign>/welt/monster`; players: `/k/<campaign>/spiel/monster` (the monsters shared with
 * them, as far as their knowledge level tells). A monster opens in the dialog at `…/:monster`;
 * `…/inhalt/:asset` opens a search hit. Game master and editors write monsters in the editor drawer
 * (`…/neu`, `…/:monster/bearbeiten`).
 */
export const monstersModule = defineFrontendModule({
  name: "monsters",
  routes: {
    campaign: [
      {
        path: "welt/monster",
        name: "campaign-monsters",
        component: list,
        meta: { nav: "campaign-monsters" },
        children: [
          { path: "neu", name: "campaign-monsters-new", component: editor },
          { path: ":monster", name: "campaign-monsters-monster", component: detail },
          { path: ":monster/bearbeiten", name: "campaign-monsters-edit", component: editor },
        ],
      },
      {
        path: "welt/monster/inhalt/:asset",
        name: "campaign-monsters-asset",
        component: byAsset,
        meta: { nav: "campaign-monsters" },
      },
    ],
    player: [
      {
        path: "monster",
        name: "player-monsters",
        component: list,
        meta: { nav: "player-monsters" },
        children: [{ path: ":monster", name: "player-monsters-monster", component: detail }],
      },
      { path: "monster/inhalt/:asset", name: "player-monsters-asset", component: byAsset, meta: { nav: "player-monsters" } },
    ],
  },
  nav: [
    {
      id: "campaign-monsters",
      area: "campaign",
      section: "world",
      label: "monsters.nav.monsters",
      icon: "nav-monster",
      route: "campaign-monsters",
      order: 40,
      permission: "monsters.read",
    },
    {
      id: "player-monsters",
      area: "player",
      section: "discoveries",
      label: "monsters.nav.monsters",
      icon: "nav-monster",
      route: "player-monsters",
      order: 38,
      permission: "monsters.read",
    },
  ],
  search: [
    {
      id: "campaign-monsters",
      kind: "page",
      label: "monsters.search.page",
      keywords: "monsters.search.pageKeywords",
      icon: "nav-monster",
      route: "campaign-monsters",
      area: "campaign",
      permission: "monsters.read",
    },
  ],
  content: [
    {
      id: "monsters",
      assetType: "MONSTER",
      label: "monsters.nav.monsters",
      icon: "nav-monster",
      routes: { campaign: "campaign-monsters-asset", player: "player-monsters-asset" },
      view: defineContentView({
        resource: "monsters",
        find: async (campaignId, assetId) => (await listMonsters(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/MonsterContent.vue")),
        idProp: "monsterId",
      }),
    },
  ],
  realtime: [
    // A monster or its stat block changed, or an item of its loot; the message names none.
    { resource: "monsters", invalidate: reloadMonsters },
    // A share changed: players may read other monsters now.
    { resource: "content-shares", invalidate: reloadMonsters },
  ],
});

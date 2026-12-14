import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listQuests } from "./api";

/** Loads the campaign's quests again after a realtime message about them or what they name. */
const reloadQuests: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "quests") }) : undefined;

const list = () => import("./views/QuestsView.vue");
const detail = () => import("./views/QuestDetailView.vue");
const byAsset = () => import("./views/QuestByAssetView.vue");
const editor = () => import("./views/QuestEditorView.vue");

/**
 * Quests of the campaign. Game master and editors: `/k/<campaign>/abenteuer/quests` (first entry of
 * "Abenteuer"); players: `/k/<campaign>/spiel/quests` (the quests shared with them). A quest opens in
 * the dialog at `…/:quest`; `…/inhalt/:asset` opens a search hit. Game master and editors write quests
 * in the editor drawer (`…/neu`, `…/:quest/bearbeiten`).
 */
export const questsModule = defineFrontendModule({
  name: "quests",
  routes: {
    campaign: [
      {
        path: "abenteuer/quests",
        name: "campaign-quests",
        component: list,
        meta: { nav: "campaign-quests" },
        children: [
          { path: "neu", name: "campaign-quests-new", component: editor },
          { path: ":quest", name: "campaign-quests-quest", component: detail },
          { path: ":quest/bearbeiten", name: "campaign-quests-edit", component: editor },
        ],
      },
      { path: "abenteuer/quests/inhalt/:asset", name: "campaign-quests-asset", component: byAsset, meta: { nav: "campaign-quests" } },
    ],
    player: [
      {
        path: "quests",
        name: "player-quests",
        component: list,
        meta: { nav: "player-quests" },
        children: [{ path: ":quest", name: "player-quests-quest", component: detail }],
      },
      { path: "quests/inhalt/:asset", name: "player-quests-asset", component: byAsset, meta: { nav: "player-quests" } },
    ],
  },
  nav: [
    {
      id: "campaign-quests",
      area: "campaign",
      section: "adventure",
      label: "quests.nav.quests",
      icon: "nav-quests",
      route: "campaign-quests",
      order: 10,
      permission: "quests.read",
    },
    {
      id: "player-quests",
      area: "player",
      section: "discoveries",
      label: "quests.nav.quests",
      icon: "nav-quests",
      route: "player-quests",
      order: 32,
      permission: "quests.read",
    },
  ],
  search: [
    {
      id: "campaign-quests",
      kind: "page",
      label: "quests.search.page",
      keywords: "quests.search.pageKeywords",
      icon: "nav-quests",
      route: "campaign-quests",
      area: "campaign",
      permission: "quests.read",
    },
  ],
  content: [
    {
      id: "quests",
      assetType: "QUEST",
      label: "quests.nav.quests",
      icon: "nav-quests",
      routes: { campaign: "campaign-quests-asset", player: "player-quests-asset" },
      view: defineContentView({
        resource: "quests",
        find: async (campaignId, assetId) => (await listQuests(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/QuestContent.vue")),
        idProp: "questId",
      }),
    },
  ],
  realtime: [
    // A quest changed, or a person, faction, place or item it names; the message names none.
    { resource: "quests", invalidate: reloadQuests },
    // A share changed: players may read other quests now, and what they name.
    { resource: "content-shares", invalidate: reloadQuests },
  ],
});

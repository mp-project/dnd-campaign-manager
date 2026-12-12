import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listStorylines, listStorylineSections } from "./api";

/** Loads the campaign's storylines again after a realtime message about them or what their scenes name. */
const reloadStorylines: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "storylines") }) : undefined;

const list = () => import("./views/StorylinesView.vue");
const storyline = () => import("./views/StorylineDetailView.vue");
const section = () => import("./views/StorylineSectionDetailView.vue");
const byAsset = () => import("./views/StorylineByAssetView.vue");
const editor = () => import("./views/StorylineEditorView.vue");
const sectionEditor = () => import("./views/StorylineSectionEditorView.vue");
const board = () => import("./views/StorylineBoardView.vue");
const focus = () => import("./views/StorylineFocusView.vue");

/**
 * Storylines of the campaign, game master and editors only (`/k/<campaign>/abenteuer/storylines`,
 * first entry of "Abenteuer"; players have none): a tree of storylines, acts and scenes. A storyline
 * opens in the dialog at `…/:storyline`, a scene at `…/:storyline/szenen/:section`;
 * `…/inhalt/:asset` opens a search hit of either. Both are written in editor drawers: storylines at
 * `…/neu` and `…/:storyline/bearbeiten`, scenes at `…/:storyline/szenen/neu` and
 * `…/:storyline/szenen/:section/bearbeiten`. The canvas of a storyline is its own page: the board at
 * `…/:storyline/board`, one act in focus at `…/:storyline/fokus?akt=<act>`; scenes are added and edited
 * over it at `…/board/szenen/neu`, `…/board/szenen/:section/bearbeiten` (and the same below `fokus`),
 * so the canvas and its draft stay open beneath the drawer.
 */
export const storylinesModule = defineFrontendModule({
  name: "storylines",
  routes: {
    campaign: [
      {
        path: "abenteuer/storylines",
        name: "campaign-storylines",
        component: list,
        meta: { nav: "campaign-storylines" },
        children: [
          { path: "neu", name: "campaign-storylines-new", component: editor },
          { path: ":storyline", name: "campaign-storylines-storyline", component: storyline },
          { path: ":storyline/bearbeiten", name: "campaign-storylines-edit", component: editor },
          { path: ":storyline/szenen/neu", name: "campaign-storylines-section-new", component: sectionEditor },
          { path: ":storyline/szenen/:section", name: "campaign-storylines-section", component: section },
          { path: ":storyline/szenen/:section/bearbeiten", name: "campaign-storylines-section-edit", component: sectionEditor },
        ],
      },
      {
        path: "abenteuer/storylines/:storyline/board",
        name: "campaign-storylines-board",
        component: board,
        meta: { nav: "campaign-storylines", fullBleed: true },
        children: [
          { path: "szenen/neu", name: "campaign-storylines-board-section-new", component: sectionEditor },
          { path: "szenen/:section/bearbeiten", name: "campaign-storylines-board-section-edit", component: sectionEditor },
        ],
      },
      {
        path: "abenteuer/storylines/:storyline/fokus",
        name: "campaign-storylines-focus",
        component: focus,
        meta: { nav: "campaign-storylines", fullBleed: true },
        children: [
          { path: "szenen/neu", name: "campaign-storylines-focus-section-new", component: sectionEditor },
          { path: "szenen/:section/bearbeiten", name: "campaign-storylines-focus-section-edit", component: sectionEditor },
        ],
      },
      { path: "abenteuer/storylines/inhalt/:asset", name: "campaign-storylines-asset", component: byAsset, meta: { nav: "campaign-storylines" } },
    ],
  },
  nav: [
    {
      id: "campaign-storylines",
      area: "campaign",
      section: "adventure",
      label: "storylines.nav.storylines",
      icon: "nav-storylines",
      route: "campaign-storylines",
      order: 5,
      permission: "storylines.read",
    },
  ],
  search: [
    {
      id: "campaign-storylines",
      kind: "page",
      label: "storylines.search.page",
      keywords: "storylines.search.pageKeywords",
      icon: "nav-storylines",
      route: "campaign-storylines",
      area: "campaign",
      permission: "storylines.read",
    },
  ],
  content: [
    {
      id: "storylines",
      assetType: "STORYLINE",
      label: "storylines.kinds.STORYLINE",
      icon: "nav-storylines",
      routes: { campaign: "campaign-storylines-asset" },
      view: defineContentView({
        resource: "storylines",
        find: async (campaignId, assetId) => (await listStorylines(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/StorylineContent.vue")),
        idProp: "storylineId",
        width: "760px",
      }),
    },
    {
      id: "storyline-sections",
      assetType: "STORYLINE_SECTION",
      label: "storylines.kinds.SCENE",
      icon: "nav-storylines",
      routes: { campaign: "campaign-storylines-asset" },
      view: defineContentView({
        resource: "storylines",
        find: async (campaignId, assetId) => ((await listStorylineSections(campaignId, { assetId })).data[0] ? { id: assetId } : null),
        body: defineAsyncComponent(() => import("./components/StorylineSectionContent.vue")),
        idProp: "sectionAssetId",
      }),
    },
  ],
  realtime: [
    // A storyline or scene changed, or a place, person or encounter a scene names; the message names none.
    { resource: "storylines", invalidate: reloadStorylines },
  ],
});

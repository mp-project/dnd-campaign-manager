import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

const audio = () => import("./views/AudioView.vue");
const playlistEditor = () => import("./views/PlaylistEditorView.vue");
const soundEditor = () => import("./views/SoundEditorView.vue");

/**
 * Music and sounds of a campaign for the game master's device: playlists, ambience layers and
 * effects on the page `/k/<campaign>/abenteuer/musik` (tabs Playlists, Ambience, Effekte), and a
 * player in the top bar that keeps playing across pages. Playlists and sounds are written in editor
 * drawers below their tab (`…/neu`, `…/:playlist/bearbeiten`, `…/ambience/:sound/bearbeiten` …).
 * Game master and editors only.
 */
export const audioModule = defineFrontendModule({
  name: "audio",
  routes: {
    campaign: [
      {
        path: "abenteuer/musik",
        name: "campaign-audio",
        component: audio,
        props: { tab: "playlists" },
        meta: { nav: "campaign-audio" },
        children: [
          { path: "neu", name: "campaign-audio-playlist-new", component: playlistEditor },
          { path: ":playlist/bearbeiten", name: "campaign-audio-playlist-edit", component: playlistEditor },
        ],
      },
      {
        path: "abenteuer/musik/ambience",
        name: "campaign-audio-ambience",
        component: audio,
        props: { tab: "ambience" },
        meta: { nav: "campaign-audio" },
        children: [
          { path: "neu", name: "campaign-audio-ambience-new", component: soundEditor },
          { path: ":sound/bearbeiten", name: "campaign-audio-ambience-edit", component: soundEditor },
        ],
      },
      {
        path: "abenteuer/musik/effekte",
        name: "campaign-audio-effects",
        component: audio,
        props: { tab: "effects" },
        meta: { nav: "campaign-audio" },
        children: [
          { path: "neu", name: "campaign-audio-effects-new", component: soundEditor },
          { path: ":sound/bearbeiten", name: "campaign-audio-effects-edit", component: soundEditor },
        ],
      },
    ],
  },
  nav: [
    {
      id: "campaign-audio",
      area: "campaign",
      section: "adventure",
      label: "audio.nav.audio",
      icon: "nav-musik-sounds",
      route: "campaign-audio",
      order: 40,
      permission: "audio.read",
    },
  ],
  search: [
    {
      id: "campaign-audio",
      kind: "page",
      label: "audio.search.page",
      keywords: "audio.search.pageKeywords",
      icon: "nav-musik-sounds",
      route: "campaign-audio",
      area: "campaign",
      permission: "audio.read",
    },
  ],
  realtime: [
    {
      resource: "audio",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "audio") }) : undefined,
    },
    {
      // Tracks and sounds carry their file's scan state.
      resource: "media",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "audio") }) : undefined,
    },
  ],
  // Loaded with the shells of the signed-in areas; Howler itself only once something plays.
  shell: {
    header: defineAsyncComponent(() => import("./components/AudioMiniPlayer.vue")),
    surface: defineAsyncComponent(() => import("./components/AudioSessionGuard.vue")),
  },
});

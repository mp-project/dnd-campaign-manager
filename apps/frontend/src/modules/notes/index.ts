import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

const editor = () => import("./views/NoteEditorView.vue");
const byAsset = () => import("./views/NoteByAssetView.vue");

/**
 * Notes of the campaign. Game master and editors: the list (`/k/<campaign>/notizen`) and the lore
 * entries under "Welt" (`…/welt/lore`), writing in the editor drawer (`…/neu`,
 * `…/:note/bearbeiten`). Players: their own notes and the ones opened to them
 * (`/k/<campaign>/spiel/notizen`). Who reads a note is the note's own visibility; the realtime
 * resource `notes` reloads the lists when one changes.
 */
export const notesModule = defineFrontendModule({
  name: "notes",
  routes: {
    campaign: [
      {
        path: "notizen",
        name: "campaign-notes",
        component: () => import("./views/NotesView.vue"),
        meta: { nav: "campaign-notes" },
        children: [
          { path: "neu", name: "campaign-notes-new", component: editor },
          { path: ":note/bearbeiten", name: "campaign-notes-edit", component: editor },
        ],
      },
      { path: "notizen/inhalt/:asset", name: "campaign-notes-asset", component: byAsset, meta: { nav: "campaign-notes" } },
      {
        path: "welt/lore",
        name: "campaign-lore",
        component: () => import("./views/NotesView.vue"),
        props: { category: "LORE" },
        meta: { nav: "campaign-lore" },
        children: [
          { path: "neu", name: "campaign-lore-new", component: editor, props: { category: "LORE" } },
          { path: ":note/bearbeiten", name: "campaign-lore-edit", component: editor, props: { category: "LORE" } },
        ],
      },
    ],
    player: [
      {
        path: "notizen",
        name: "player-notes",
        component: () => import("./views/PlayerNotesView.vue"),
        meta: { nav: "player-notes" },
      },
      { path: "notizen/inhalt/:asset", name: "player-notes-asset", component: byAsset, meta: { nav: "player-notes" } },
    ],
  },
  nav: [
    {
      id: "campaign-lore",
      area: "campaign",
      section: "world",
      label: "notes.nav.lore",
      icon: "orig-buch",
      route: "campaign-lore",
      order: 90,
      permission: "notes.read",
    },
    {
      id: "campaign-notes",
      area: "campaign",
      section: "play",
      label: "notes.nav.notes",
      icon: "nav-notizen",
      route: "campaign-notes",
      order: 30,
      mobile: true,
      permission: "notes.read",
    },
    {
      id: "player-notes",
      area: "player",
      section: "start",
      label: "notes.nav.notes",
      mobileLabel: "notes.nav.notes",
      icon: "nav-notizen",
      route: "player-notes",
      order: 40,
      permission: "notes.read",
    },
  ],
  search: [
    {
      id: "campaign-note-create",
      kind: "action",
      label: "notes.search.create",
      keywords: "notes.search.createKeywords",
      icon: "nav-notizen",
      route: "campaign-notes-new",
      area: "campaign",
      permission: "notes.create",
    },
    {
      id: "campaign-lore",
      kind: "page",
      label: "notes.search.lore",
      keywords: "notes.search.loreKeywords",
      icon: "orig-buch",
      route: "campaign-lore",
      area: "campaign",
      permission: "notes.read",
    },
  ],
  content: [
    {
      id: "lore",
      assetType: "NOTE",
      facet: "LORE",
      label: "notes.nav.lore",
      icon: "orig-buch",
      routes: { campaign: "campaign-notes-asset", player: "player-notes-asset" },
    },
    {
      id: "notes",
      assetType: "NOTE",
      label: "notes.nav.notes",
      icon: "nav-notizen",
      routes: { campaign: "campaign-notes-asset", player: "player-notes-asset" },
    },
  ],
  realtime: [
    {
      // A note changed; the message names none, because who reads one differs per member.
      resource: "notes",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "notes") }) : undefined,
    },
  ],
});

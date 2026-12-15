import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";
import type { RealtimeHandler } from "@/core/realtime/handlers";

import { listCharacters } from "./api";
import { areaRoutes, myCharacterRoute } from "./routes";

/** Loads the characters again after a realtime message about them or what they are built of. */
const reloadCharacters: RealtimeHandler["invalidate"] = (message, queryClient) =>
  message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "characters") }) : undefined;

/**
 * The player characters of a campaign. Game master and editors: `/k/<campaign>/charaktere`;
 * players: `/k/<campaign>/spiel/charaktere`. Every member creates characters in the wizard
 * (`…/neu`); a character opens as its sheet (`…/:character`, tabs `merkmale`, `beschreibung`), its
 * build changes in the wizard over the sheet (`…/:character/aufbau`). Other players' characters
 * show only the group's short view.
 */
export const charactersModule = defineFrontendModule({
  name: "characters",
  routes: {
    campaign: areaRoutes("campaign", "charaktere", "campaign-characters"),
    player: [...areaRoutes("player", "charaktere", "player-characters"), myCharacterRoute],
  },
  nav: [
    {
      id: "campaign-characters",
      area: "campaign",
      section: "play",
      label: "characters.nav.characters",
      icon: "nav-charaktere",
      route: "campaign-characters",
      order: 10,
      permission: "characters.read",
    },
    {
      id: "player-characters",
      area: "player",
      section: "start",
      label: "characters.nav.group",
      icon: "nav-gruppe",
      route: "player-characters",
      order: 20,
      permission: "characters.read",
    },
    {
      id: "player-my-character",
      area: "player",
      section: "start",
      label: "characters.nav.myCharacter",
      mobileLabel: "characters.nav.character",
      icon: "nav-mein-charakter",
      route: "player-my-character",
      order: 25,
      permission: "characters.read",
    },
  ],
  search: [
    {
      id: "campaign-character-create",
      kind: "action",
      label: "characters.create",
      keywords: "characters.search.createKeywords",
      icon: "nav-charaktere",
      route: "campaign-characters-new",
      area: "campaign",
      permission: "characters.create",
    },
    {
      id: "campaign-characters",
      kind: "page",
      label: "characters.search.page",
      keywords: "characters.search.pageKeywords",
      icon: "nav-charaktere",
      route: "campaign-characters",
      area: "campaign",
      permission: "characters.read",
    },
  ],
  content: [
    {
      id: "characters",
      assetType: "PLAYER_CHARACTER",
      label: "characters.nav.characters",
      icon: "nav-charaktere",
      routes: { campaign: "campaign-characters-asset", player: "player-characters-asset" },
      // Mentions, references and pinned windows show the short view everybody may read.
      view: defineContentView({
        resource: "characters",
        find: async (campaignId, assetId) => (await listCharacters(campaignId, { assetId })).data[0],
        body: defineAsyncComponent(() => import("./components/CharacterContent.vue")),
        idProp: "characterId",
      }),
    },
  ],
  realtime: [
    // A character changed; the message names none.
    { resource: "characters", invalidate: reloadCharacters },
    // What characters are built of changed: names, released content and computed values follow.
    { resource: "species", invalidate: reloadCharacters },
    { resource: "classes", invalidate: reloadCharacters },
    { resource: "backgrounds", invalidate: reloadCharacters },
    { resource: "feats", invalidate: reloadCharacters },
    { resource: "features", invalidate: reloadCharacters },
    { resource: "spells", invalidate: reloadCharacters },
    // The campaign's settings decide what a sheet offers: progression (experience or milestones, rolling) and player rights.
    { resource: "campaign-settings", invalidate: reloadCharacters },
  ],
});

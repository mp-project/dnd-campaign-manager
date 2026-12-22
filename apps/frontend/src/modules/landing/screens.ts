import type { MessageKey } from "@/core/i18n/keys";

import characterSheet from "./assets/screens/character-sheet-de.webp";
import map from "./assets/screens/map.webp";
import marketplace from "./assets/screens/marketplace.webp";
import marketplaceBundle from "./assets/screens/marketplace-bundle.webp";
import marketplaceCommunity from "./assets/screens/marketplace-community.webp";
import quest from "./assets/screens/quest.webp";
import reputation from "./assets/screens/reputation.webp";
import sessions from "./assets/screens/sessions.webp";
import storyline from "./assets/screens/storyline.webp";

/**
 * Screenshots shown on the start page (1600 × 1000 unless `width` and `height` say otherwise,
 * German example content), each with its description and the screen of the demo it shows
 * (`demoPath`, the clickdummy's hash route).
 */
export type Screen = { src: string; alt: MessageKey; demoPath: string; width?: number; height?: number };

export const SCREEN_WIDTH = 1600;
export const SCREEN_HEIGHT = 1000;

export const SCREENS = {
  storyline: { src: storyline, alt: "landing.screens.storyline", demoPath: "/kampagne/abenteuer/storylines/schatten-elaria/akt" },
  map: { src: map, alt: "landing.screens.map", demoPath: "/kampagne/welt/orte/atlas" },
  quest: { src: quest, alt: "landing.screens.quest", demoPath: "/kampagne/abenteuer/quests/siegel-nordtor/bearbeiten" },
  character: { src: characterSheet, alt: "landing.screens.character", demoPath: "/spiel/charakter", width: 1500, height: 1671 },
  reputation: { src: reputation, alt: "landing.screens.reputation", demoPath: "/kampagne/welt/ruf" },
  sessions: { src: sessions, alt: "landing.screens.sessions", demoPath: "/kampagne/sessions" },
  marketplace: { src: marketplace, alt: "landing.screens.marketplace", demoPath: "/marketplace" },
  marketplaceBundle: { src: marketplaceBundle, alt: "landing.screens.marketplaceBundle", demoPath: "/marketplace" },
  marketplaceCommunity: { src: marketplaceCommunity, alt: "landing.screens.marketplaceCommunity", demoPath: "/marketplace" },
} satisfies Record<string, Screen>;

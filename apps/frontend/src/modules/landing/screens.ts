import type { Locale } from "@dnd/i18n";

import type { MessageKey } from "@/core/i18n/keys";

import atlasDe from "./assets/features/maps-atlas-de.webp";
import atlasEn from "./assets/features/maps-atlas-en.webp";
import sessionsDe from "./assets/features/sessions-list-de.webp";
import sessionsEn from "./assets/features/sessions-list-en.webp";
import storylineDe from "./assets/features/storyline-scene-de.webp";
import storylineEn from "./assets/features/storyline-scene-en.webp";
import characterSheetDe from "./assets/screens/character-sheet-de.webp";
import characterSheetEn from "./assets/screens/character-sheet-en.webp";
import bundleDe from "./assets/screens/marketplace-bundle-de.webp";
import bundleEn from "./assets/screens/marketplace-bundle-en.webp";
import communityDe from "./assets/screens/marketplace-community-de.webp";
import communityEn from "./assets/screens/marketplace-community-en.webp";
import officialDe from "./assets/screens/marketplace-official-de.webp";
import officialEn from "./assets/screens/marketplace-official-en.webp";
import questDe from "./assets/screens/quest-de.webp";
import questEn from "./assets/screens/quest-en.webp";
import reputationDe from "./assets/screens/reputation-de.webp";
import reputationEn from "./assets/screens/reputation-en.webp";

/**
 * Screenshots of the app with the example campaign "Die Schatten von Elaria", one per language
 * (1600 × 1000 unless `width` and `height` say otherwise), each with its description and the
 * screen of the demo it shows (`demoPath`, the clickdummy's hash route).
 */
export type Screen = { src: Readonly<Record<Locale, string>>; alt: MessageKey; demoPath: string; width?: number; height?: number };

export const SCREEN_WIDTH = 1600;
export const SCREEN_HEIGHT = 1000;

/** The picture of a screen in the page's language. */
export const screenSource = (screen: Screen, locale: string): string => screen.src[locale as Locale] ?? screen.src.de;

export const SCREENS = {
  storyline: { src: { de: storylineDe, en: storylineEn }, alt: "landing.screens.storyline", demoPath: "/kampagne/abenteuer/storylines/schatten-elaria/akt" },
  map: { src: { de: atlasDe, en: atlasEn }, alt: "landing.screens.map", demoPath: "/kampagne/welt/orte/atlas" },
  quest: { src: { de: questDe, en: questEn }, alt: "landing.screens.quest", demoPath: "/kampagne/abenteuer/quests/siegel-nordtor/bearbeiten" },
  character: { src: { de: characterSheetDe, en: characterSheetEn }, alt: "landing.screens.character", demoPath: "/spiel/charakter", width: 1500, height: 1671 },
  reputation: { src: { de: reputationDe, en: reputationEn }, alt: "landing.screens.reputation", demoPath: "/kampagne/welt/ruf" },
  sessions: { src: { de: sessionsDe, en: sessionsEn }, alt: "landing.screens.sessions", demoPath: "/kampagne/sessions" },
  marketplace: { src: { de: officialDe, en: officialEn }, alt: "landing.screens.marketplace", demoPath: "/marketplace" },
  marketplaceBundle: { src: { de: bundleDe, en: bundleEn }, alt: "landing.screens.marketplaceBundle", demoPath: "/marketplace" },
  marketplaceCommunity: { src: { de: communityDe, en: communityEn }, alt: "landing.screens.marketplaceCommunity", demoPath: "/marketplace" },
} satisfies Record<string, Screen>;

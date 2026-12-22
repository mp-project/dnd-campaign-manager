import type { Locale } from "@dnd/i18n";

import type { IconName } from "@/components/base/iconNames";
import type { HeadPicture } from "@/components/layout/PublicPageHead.vue";
import backpack from "@/components/layout/assets/props/backpack.webp";
import compass from "@/components/layout/assets/props/compass.webp";
import dice from "@/components/layout/assets/props/dice.webp";
import helmet from "@/components/layout/assets/props/helmet.webp";
import hourglass from "@/components/layout/assets/props/hourglass.webp";
import keys from "@/components/layout/assets/props/keys.webp";
import lantern from "@/components/layout/assets/props/lantern.webp";
import seal from "@/components/layout/assets/props/seal.webp";
import shield from "@/components/layout/assets/props/shield.webp";
import spyglass from "@/components/layout/assets/props/spyglass.webp";
import tankard from "@/components/layout/assets/props/tankard.webp";
import bard from "@/components/layout/assets/figures/bard.webp";
import cartographer from "@/components/layout/assets/figures/cartographer.webp";
import type { MessageKey } from "@/core/i18n/keys";
import { FEATURE_ROUTES, type FeatureId } from "@/modules/guides/guidePages";
import type { ArticleId } from "@/modules/guides/articles/catalog";
import type { TemplateId } from "@/modules/guides/templates/catalog";
import type { ToolId } from "@/modules/guides/tools/catalog";

import characterSheetHead from "./assets/heads/character-sheet.webp";
import featuresHead from "./assets/heads/features.webp";
import mapsHead from "./assets/heads/maps.webp";
import sessionsHead from "./assets/heads/sessions.webp";
import storylinesHead from "./assets/heads/storylines.webp";
import creationDe from "./assets/features/character-creation-de.webp";
import creationEn from "./assets/features/character-creation-en.webp";
import atlasDe from "./assets/features/maps-atlas-de.webp";
import atlasEn from "./assets/features/maps-atlas-en.webp";
import markersDe from "./assets/features/maps-markers-de.webp";
import markersEn from "./assets/features/maps-markers-en.webp";
import placesDe from "./assets/features/maps-place-de.webp";
import placesEn from "./assets/features/maps-place-en.webp";
import chronicleDe from "./assets/features/sessions-chronicle-de.webp";
import chronicleEn from "./assets/features/sessions-chronicle-en.webp";
import inviteDe from "./assets/features/sessions-list-de.webp";
import inviteEn from "./assets/features/sessions-list-en.webp";
import prepareDe from "./assets/features/sessions-editor-de.webp";
import prepareEn from "./assets/features/sessions-editor-en.webp";
import choicesDe from "./assets/features/storyline-scene-de.webp";
import choicesEn from "./assets/features/storyline-scene-en.webp";
import tableDe from "./assets/features/storyline-table-de.webp";
import tableEn from "./assets/features/storyline-table-en.webp";

/**
 * A screenshot of the app with the example campaign "Die Schatten von Elaria" (1600 × 1000), one
 * per language, and the screen of the demo it matches (`demoPath`, the clickdummy's hash route).
 */
type FeatureScreen = { src: Record<Locale, string>; demoPath: string };

/** The moving stages of the start page a section can show instead of a screenshot. */
type FeatureShowcase = "storylineTour" | "characterSheet" | "inventory";

/** A prop from the adventurer's pack placed at a row's edge (`FeaturePageView` positions them). */
export type FeatureProp = { src: string; name: string };

type FeatureSection = {
  id: string;
  icon: IconName;
  screen?: FeatureScreen;
  showcase?: FeatureShowcase;
  prop?: FeatureProp;
};

export type FeaturePage = {
  id: FeatureId;
  route: string;
  icon: IconName;
  /** Where the overview lists it. */
  group: "prepare" | "play";
  head: HeadPicture;
  sections: readonly FeatureSection[];
  /** How many questions the page answers (`faq.q<n>`, `faq.a<n>`). */
  questions: number;
  /** Who leans on the players' card, or what lies beside it. */
  companion: { kind: "figure" | "prop"; src: string };
  related: { articles: readonly ArticleId[]; templates: readonly TemplateId[]; tools: readonly ToolId[] };
};

const prop = (name: string, src: string): FeatureProp => ({ name, src });

/** The feature pages in the order of the overview and the footer. */
export const FEATURE_PAGES: readonly FeaturePage[] = [
  {
    id: "storylines",
    route: FEATURE_ROUTES.storylines,
    icon: "nav-storylines",
    group: "prepare",
    head: { variant: "night", image: storylinesHead, art: "headStorylines" },
    sections: [
      { id: "board", icon: "nav-storylines", showcase: "storylineTour" },
      {
        id: "choices",
        icon: "ui-flag",
        screen: { src: { de: choicesDe, en: choicesEn }, demoPath: "/kampagne/abenteuer/storylines/schatten-elaria/fokus" },
        prop: prop("seal", seal),
      },
      {
        id: "table",
        icon: "nav-spielbrett",
        screen: { src: { de: tableDe, en: tableEn }, demoPath: "/kampagne/sessions/9/live" },
        prop: prop("keys", keys),
      },
    ],
    questions: 4,
    companion: { kind: "prop", src: lantern },
    related: { articles: ["threads", "campaign"], templates: ["campaign"], tools: [] },
  },
  {
    id: "maps",
    route: FEATURE_ROUTES.maps,
    icon: "ui-map",
    group: "prepare",
    head: { variant: "parchment", image: mapsHead, art: "headMaps" },
    sections: [
      {
        id: "atlas",
        icon: "ui-map",
        screen: { src: { de: atlasDe, en: atlasEn }, demoPath: "/kampagne/welt/orte/atlas" },
        prop: prop("compass", compass),
      },
      { id: "markers", icon: "ui-pin", screen: { src: { de: markersDe, en: markersEn }, demoPath: "/kampagne/welt/orte/raum" } },
      {
        id: "places",
        icon: "nav-orte",
        screen: { src: { de: placesDe, en: placesEn }, demoPath: "/kampagne/welt/orte" },
        prop: prop("spyglass", spyglass),
      },
    ],
    questions: 4,
    companion: { kind: "figure", src: cartographer },
    related: { articles: ["campaign", "firstSession"], templates: ["campaign"], tools: [] },
  },
  {
    id: "characterSheet",
    route: FEATURE_ROUTES.characterSheet,
    icon: "nav-charaktere",
    group: "play",
    head: { variant: "candle", image: characterSheetHead, indoor: true },
    sections: [
      { id: "combat", icon: "ui-shield", showcase: "characterSheet", prop: prop("shield", shield) },
      { id: "inventory", icon: "orig-truhe", showcase: "inventory", prop: prop("backpack", backpack) },
      {
        id: "creation",
        icon: "ui-sparkle",
        screen: { src: { de: creationDe, en: creationEn }, demoPath: "/kampagne/charaktere" },
      },
    ],
    questions: 5,
    companion: { kind: "prop", src: helmet },
    related: { articles: [], templates: ["characterSheet", "backstory"], tools: ["pointBuy", "xp", "dice"] },
  },
  {
    id: "sessions",
    route: FEATURE_ROUTES.sessions,
    icon: "nav-sessions",
    group: "play",
    head: { variant: "candle", image: sessionsHead, indoor: true },
    sections: [
      {
        id: "invite",
        icon: "ui-calendar",
        screen: { src: { de: inviteDe, en: inviteEn }, demoPath: "/kampagne/sessions" },
        prop: prop("hourglass", hourglass),
      },
      {
        id: "prepare",
        icon: "ui-scroll",
        screen: { src: { de: prepareDe, en: prepareEn }, demoPath: "/kampagne/sessions/10/bearbeiten" },
        prop: prop("dice", dice),
      },
      {
        id: "chronicle",
        icon: "ui-hourglass",
        screen: { src: { de: chronicleDe, en: chronicleEn }, demoPath: "/kampagne/sessions" },
        prop: prop("tankard", tankard),
      },
    ],
    questions: 4,
    companion: { kind: "figure", src: bard },
    related: { articles: ["schedule", "closing", "sessionZero"], templates: ["sessionNotes", "sessionZero"], tools: [] },
  },
];

/** The overview's head and the props it scatters, one from each page. */
export const FEATURES_HUB = {
  head: { variant: "morning", image: featuresHead, art: "headFeatures" },
  props: [prop("seal", seal), prop("compass", compass), prop("shield", shield), prop("hourglass", hourglass)],
} as const satisfies { head: HeadPicture; props: readonly FeatureProp[] };

/** The areas without a page of their own yet, in the overview's "also" list. */
export const FEATURES_ALSO = [
  { id: "encounters", icon: "nav-encounter" },
  { id: "reputation", icon: "nav-fraktionen" },
  { id: "board", icon: "nav-spielbrett" },
  { id: "marketplace", icon: "nav-marketplace" },
  { id: "compendium", icon: "nav-kompendium" },
  { id: "sounds", icon: "nav-musik-sounds" },
  { id: "notes", icon: "nav-notizen" },
] as const satisfies readonly { id: string; icon: IconName }[];

// i18n-dynamic: landing.featurePages.*
export const featureKey = (id: FeatureId | "hub", rest: string) => `landing.featurePages.${id}.${rest}` as MessageKey;

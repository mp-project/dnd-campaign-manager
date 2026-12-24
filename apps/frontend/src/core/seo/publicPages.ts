import { DEFAULT_LOCALE, type Locale, localizedPath, SUPPORTED_LOCALES } from "@dnd/i18n";
import type { RouteLocationNormalizedLoaded } from "vue-router";

import { SIGN_UP_MODE } from "../auth/signUpMode.ts";

/**
 * The public pages: the one list for search engines (indexing, sitemap, prerendering) and the page
 * transition of the public area. A route that is not listed here is app or utility: it gets
 * `noindex` (`installAppHead`). `name` is the route name (for pages made with `localizedRoutes`
 * the base name, `meta.localizedName`), `path` the address without language (`""` = start page).
 */
export interface PublicPage {
  name: string;
  path: string;
  /** The path in other languages where it differs from `path` (`tools/encounter-calculator`). */
  paths?: Partial<Record<Locale, string>>;
  /** Languages the page exists in; more than one only for pages made with `localizedRoutes`. */
  locales: readonly Locale[];
  /** Indexed and listed in the sitemap. */
  index: boolean;
  /** Saved as HTML at build time. */
  prerender: boolean;
  /** Changes between two such pages fade (animation plan, public area only). */
  pageTransition: boolean;
}

const GERMAN_ONLY = [DEFAULT_LOCALE] as const;

export const PUBLIC_PAGES: readonly PublicPage[] = [
  { name: "landing", path: "", locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-faq", path: "faq", locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-roadmap", path: "roadmap", locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-features", path: "funktionen", paths: { en: "features" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-feature-storylines", path: "funktionen/storylines", paths: { en: "features/storylines" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-feature-maps", path: "funktionen/karten", paths: { en: "features/maps" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-feature-encounters", path: "funktionen/encounter", paths: { en: "features/encounters" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-feature-marketplace", path: "funktionen/marktplatz", paths: { en: "features/marketplace" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-feature-character-sheet", path: "funktionen/charakterbogen", paths: { en: "features/character-sheet" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "landing-feature-sessions", path: "funktionen/sessions", paths: { en: "features/sessions" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "import-format", path: "importformat", locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides", path: "werkzeuge", paths: { en: "tools" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-encounter", path: "werkzeuge/encounter-rechner", paths: { en: "tools/encounter-calculator" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-xp", path: "werkzeuge/xp-rechner", paths: { en: "tools/xp-calculator" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-point-buy", path: "werkzeuge/point-buy", paths: { en: "tools/point-buy" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-dice", path: "werkzeuge/wuerfel", paths: { en: "tools/dice-roller" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-names", path: "werkzeuge/npc-namen", paths: { en: "tools/npc-names" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-templates", path: "vorlagen", paths: { en: "templates" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-character-sheet", path: "vorlagen/charakterbogen", paths: { en: "templates/character-sheet" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-session-zero", path: "vorlagen/session-zero", paths: { en: "templates/session-zero" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-session-notes", path: "vorlagen/session-protokoll", paths: { en: "templates/session-notes" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-npc", path: "vorlagen/npc-steckbrief", paths: { en: "templates/npc-template" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-campaign", path: "vorlagen/kampagnenplanung", paths: { en: "templates/campaign-planner" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-encounter", path: "vorlagen/encounter-planer", paths: { en: "templates/encounter-planner" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-backstory", path: "vorlagen/charakter-hintergrund", paths: { en: "templates/character-backstory" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-template-dm-screen", path: "vorlagen/spielleiterschirm", paths: { en: "templates/dm-screen" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-articles", path: "anleitungen", paths: { en: "guides" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-campaign", path: "anleitungen/kampagne-planen", paths: { en: "guides/plan-a-campaign" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-session-zero", path: "anleitungen/session-zero", paths: { en: "guides/session-zero" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-first-session", path: "anleitungen/erste-session-leiten", paths: { en: "guides/run-your-first-session" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-npcs", path: "anleitungen/npcs-schreiben", paths: { en: "guides/write-npcs" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-encounters", path: "anleitungen/encounter-ausbalancieren", paths: { en: "guides/balance-encounters" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-closing", path: "anleitungen/session-abschliessen", paths: { en: "guides/end-a-session" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-threads", path: "anleitungen/handlungsfaeden-planen", paths: { en: "guides/plan-plot-threads" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "guides-article-schedule", path: "anleitungen/termine-finden", paths: { en: "guides/schedule-sessions" }, locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "contact", path: "kontakt", locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: true },
  { name: "legal-imprint", path: "impressum", locales: GERMAN_ONLY, index: true, prerender: true, pageTransition: true },
  { name: "legal-privacy", path: "datenschutz", locales: GERMAN_ONLY, index: true, prerender: true, pageTransition: true },
  { name: "legal-terms", path: "nutzungsbedingungen", locales: GERMAN_ONLY, index: true, prerender: true, pageTransition: true },
  // Only the frame is prerendered; the form needs the browser.
  { name: "auth-login", path: "login", locales: GERMAN_ONLY, index: true, prerender: true, pageTransition: false },
  { name: "auth-register", path: "registrieren", locales: GERMAN_ONLY, index: false, prerender: true, pageTransition: false },
  ...(SIGN_UP_MODE === "waitlist"
    ? [{ name: "auth-waitlist", path: "warteliste", locales: SUPPORTED_LOCALES, index: true, prerender: true, pageTransition: false }]
    : []),
];

/** The listed page a route shows, if any. */
export function publicPageOf(route: Pick<RouteLocationNormalizedLoaded, "name" | "meta">): PublicPage | undefined {
  const name = route.meta.localizedName ?? (typeof route.name === "string" ? route.name : undefined);
  return PUBLIC_PAGES.find((page) => page.name === name);
}

/** The address of a page in one language: its own path there, under the language's prefix. */
export function pageAddress(page: Pick<PublicPage, "path" | "paths">, locale: Locale): string {
  return localizedPath(page.paths?.[locale] ?? page.path, locale);
}

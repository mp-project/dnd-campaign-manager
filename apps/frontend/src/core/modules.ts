import type { Locale } from "@dnd/i18n";
import type { Component } from "vue";
import type { RouteRecordRaw } from "vue-router";

import type { CampaignFeature } from "@/core/campaign/campaignFeatures";
import type { IconName } from "@/components/base/iconNames";
import type { ContentView } from "@/core/content/contentPeek";
import type { MessageKey } from "@/core/i18n/keys";
import type { LetterKind } from "@/core/letters";
import type { RealtimeHandler } from "@/core/realtime/handlers";
import type { SearchAssetType } from "@/core/search/useSearch";

/**
 * Where a route lives, which decides its shell and URL prefix:
 * - `account`: global pages in the AppShell (`/dashboard`, later `/konto/...`)
 * - `campaign`: game master and editors in the AppShell under `/k/<campaign>/...`
 * - `player`: the player view in the PlayerShell under `/k/<campaign>/spiel/...`
 * - `bare`: pages without navigation (sign-in)
 */
type RouteArea = "account" | "campaign" | "player" | "bare";

/**
 * Where a module lists its routes: an area, or `table`, the pages of the campaign area in the shell
 * of the game table (`/k/<campaign>/spieltisch/...`, without the app's navigation).
 */
export type RouteGroup = RouteArea | "table";

/**
 * Sections of the campaign navigation, in this order. `world`, `adventure` and `compendium` are
 * collapsible groups; a divider separates the content from `play` and `play` from `manage`.
 */
export type CampaignNavSection = "start" | "world" | "adventure" | "compendium" | "play" | "manage";
/**
 * Sections of the player view: `start` stands at the top (overview, discoveries, characters,
 * notes), the others are groups that collapse (`play` sessions, chronicle and rules; `compendium`).
 */
export type PlayerNavSection = "start" | "play" | "compendium";

export type NavItem = {
  /** Unique; routes set `meta.nav` to it to mark the entry active. */
  id: string;
  label: MessageKey;
  icon: IconName;
  /** Route name; campaign routes get the current campaign as parameter. */
  route: string;
  /** Sorts entries within their section. */
  order: number;
  /** Hidden unless the viewer has this permission (only what the API would refuse anyway). */
  permission?: string;
  /** Campaign entries: hidden unless this campaign feature (`FrontendModule.features`) is on. */
  feature?: string;
} & (
  | { area: "account" }
  | {
      area: "campaign";
      section: CampaignNavSection;
      /**
       * One of the few targets in the mobile bottom bar, or the stand-in for one (`instead`, an entry's
       * id) while a campaign feature is on (`during`).
       */
      mobile?: boolean | { instead: string; during: string };
    }
  | {
      area: "player";
      section: PlayerNavSection;
      /** Short label for the mobile bottom bar; entries without it stay in the menu. */
      mobileLabel?: MessageKey;
    }
  /** Header of the public pages; `route` is the base name of a page made with `localizedRoutes`. */
  | { area: "public" }
);

/**
 * One frontend module, named and bounded like its backend module. `app/modules.ts` lists them;
 * the router and the navigation are built from that list.
 */
export type FrontendModule = {
  name: string;
  routes?: Partial<Record<RouteGroup, RouteRecordRaw[]>>;
  nav?: NavItem[];
  /** What the module loads again when the realtime channel says one of its resources changed. */
  realtime?: RealtimeHandler[];
  /**
   * Parts the module adds to the shells of the signed-in areas (AppShell and PlayerShell):
   * `header` sits in the top bars before the account menu, `surface` lies over the work surface
   * (its own layer, absolutely placed, so it moves no content).
   */
  shell?: Partial<Record<ShellSlot, Component>>;
  /** Kinds of letters (in-app notifications) the module sends; see `@/core/letters`. */
  letters?: LetterKind[];
  /**
   * Pages and actions the general search offers besides the navigation entries (tabs of a page,
   * "Kampagne erstellen" …). Shown only where their area fits and the viewer has `permission`.
   */
  search?: SearchEntry[];
  /**
   * Kinds of campaign content the general search finds once their pages exist: the palette asks
   * the campaign search for these asset types and opens a hit through the route of the view.
   */
  content?: SearchContentKind[];
  /** Parts of a campaign switched on or off by a setting this module owns (`@/core/campaign/campaignFeatures`). */
  features?: CampaignFeature[];
};

/** A kind of content of the general search (`FrontendModule.content`). */
export type SearchContentKind = {
  /** Unique; names the section of pickers ("lore"). */
  id: string;
  assetType: SearchAssetType;
  /** A group of the type (`facet` of the search, e.g. the notes' category `LORE`); without it the kind takes the rest of the type. */
  facet?: string;
  label: MessageKey;
  icon: IconName;
  /**
   * Route names by view, each taking the campaign and the hit's asset (`asset`, a ref segment)
   * as parameters; the view without a route doesn't find the kind.
   */
  routes: Partial<Record<"campaign" | "player", string>>;
  /**
   * How the kind shows over what is open (`defineContentView`): peeks for references in dialogs
   * and mentions, pinned windows; without it they open through `routes`.
   */
  view?: ContentView;
};

/** A page or action of the general search (`FrontendModule.search`). */
export type SearchEntry = {
  id: string;
  kind: "page" | "action";
  label: MessageKey;
  /** Further words that find it (translated), e.g. "Passwort" for the sign-in tab. */
  keywords?: MessageKey;
  icon: IconName;
  /** Route name; campaign and player routes get the current campaign as parameter. */
  route: string;
  query?: Record<string, string>;
  /** `account` everywhere, `campaign`/`player` only with a current campaign in that view. */
  area: "account" | "campaign" | "player";
  /** Account entries check global permissions, campaign entries the campaign's. */
  permission?: string;
  /** Campaign entries: hidden unless this campaign feature is on. */
  feature?: string;
};

export type ShellSlot = "header" | "surface";

export function defineFrontendModule(module: FrontendModule): FrontendModule {
  return module;
}

declare module "vue-router" {
  interface RouteMeta {
    /** Set by the router for every route from the area it was registered in. */
    area?: RouteArea;
    /** Id of the navigation entry this page belongs to. */
    nav?: string;
    /**
     * Routes naming the same page are one page (the character sheet's tabs): changing between them
     * neither brings a page in nor scrolls up. A lazy component alone can't tell, since each route
     * holds its own loader until it is first opened.
     */
    page?: string;
    /** The page brings its own padding (canvas, board). */
    fullBleed?: boolean;
    /** The page fills the window alone, without the shell's bars (the board on a second screen). */
    presentation?: boolean;
    /** Public pages with the language in the address (`localizedRoutes`): the page's language. */
    locale?: Locale;
    /** Public pages: the route name without language, to address the page in another language. */
    localizedName?: string;
  }
}

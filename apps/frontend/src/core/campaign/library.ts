import { queryOptions } from "@tanstack/vue-query";
import { ref } from "vue";
import type { RouterHistory } from "vue-router";

import { cachePolicy } from "@/core/api/cachePolicy";
import { api, unwrap } from "@/core/api/client";
import { meKey } from "@/core/api/queryClient";

/**
 * The account's library is a container like a campaign (kind `LIBRARY`), but never shown as one.
 * Inside the app its pages are the campaign area's under the fixed segment `bibliothek`
 * (`/k/bibliothek/kompendium/gegenstaende`), so every module's routes and links work unchanged;
 * the browser shows them as `/bibliothek/<kind>` (`libraryHistory`). The guard opens the library
 * for that segment and notes its id (`libraryId`), which `campaignIdOfParam` answers for it.
 */
export const LIBRARY_SEGMENT = "bibliothek";

/** Id of the signed-in account's library, set by the guard whenever a library page opens. */
export const libraryId = ref<string | null>(null);

/** The account's library, set up on its first use (`POST /me/library`). */
export const libraryQuery = queryOptions({
  queryKey: meKey("library"),
  queryFn: () => unwrap(api.POST("/api/v1/me/library")),
  ...cachePolicy("private"),
});

/** The account's library without setting it up: null before its first use. */
export const myLibraryQuery = queryOptions({
  queryKey: meKey("library", "own"),
  queryFn: async () => (await unwrap(api.GET("/api/v1/me/library"))).library,
  ...cachePolicy("private"),
});

/**
 * Kinds of content the library holds: the browser's `/bibliothek/<kind>` and the campaign area's
 * path of the kind's list. The nav ids say which navigation entries the library shows.
 */
export const LIBRARY_KINDS = [
  { slug: "gegenstaende", path: "kompendium/gegenstaende", nav: "campaign-items" },
  { slug: "zauber", path: "kompendium/zauber", nav: "campaign-spells" },
  { slug: "talente", path: "kompendium/talente", nav: "campaign-feats" },
  { slug: "hintergruende", path: "kompendium/hintergruende", nav: "campaign-backgrounds" },
  { slug: "klassen", path: "kompendium/klassen", nav: "campaign-classes" },
  { slug: "spezies", path: "kompendium/spezies", nav: "campaign-species" },
  { slug: "orte", path: "welt/orte", nav: "campaign-locations" },
  { slug: "personen", path: "welt/personen", nav: "campaign-npcs" },
  { slug: "fraktionen", path: "welt/fraktionen", nav: "campaign-factions" },
  { slug: "monster", path: "welt/monster", nav: "campaign-monsters" },
  { slug: "quests", path: "abenteuer/quests", nav: "campaign-quests" },
  { slug: "encounter", path: "abenteuer/encounter", nav: "campaign-encounters" },
  { slug: "musik", path: "abenteuer/musik", nav: "campaign-audio" },
] as const;

/** Library pages with an address of their own besides the kinds: its imports (content saved from campaigns). */
const LIBRARY_PAGES = [...LIBRARY_KINDS, { slug: "daten", path: "einstellungen/daten" }] as const;

const APP_PREFIX = `/k/${LIBRARY_SEGMENT}/`;
const BROWSER_PREFIX = `/${LIBRARY_SEGMENT}/`;

function splitPath(location: string): [string, string] {
  const at = location.search(/[?#]/);
  return at < 0 ? [location, ""] : [location.slice(0, at), location.slice(at)];
}

const startsAt = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** The browser's address of an app location: `/k/bibliothek/welt/orte/x` → `/bibliothek/orte/x`. */
export function toBrowserLocation(location: string): string {
  const [path, rest] = splitPath(location);
  if (!path.startsWith(APP_PREFIX)) return location;
  const inside = path.slice(APP_PREFIX.length);
  const kind = LIBRARY_PAGES.find((entry) => startsAt(inside, entry.path));
  if (!kind) return location;
  return `${BROWSER_PREFIX}${kind.slug}${inside.slice(kind.path.length)}${rest}`;
}

/** The app location of a browser address: `/bibliothek/orte/x` → `/k/bibliothek/welt/orte/x`; others stay. */
export function toAppLocation(location: string): string {
  const [path, rest] = splitPath(location);
  if (!path.startsWith(BROWSER_PREFIX)) return location;
  const inside = path.slice(BROWSER_PREFIX.length);
  const kind = LIBRARY_PAGES.find((entry) => startsAt(inside, entry.slug));
  if (!kind) return location;
  return `${APP_PREFIX}${kind.path}${inside.slice(kind.slug.length)}${rest}`;
}

/** A router history that shows library pages at `/bibliothek/<kind>` and routes them as campaign pages. */
export function libraryHistory(inner: RouterHistory): RouterHistory {
  return {
    get base() {
      return inner.base;
    },
    get location() {
      return toAppLocation(inner.location);
    },
    get state() {
      return inner.state;
    },
    push: (to, data) => inner.push(toBrowserLocation(to), data),
    replace: (to, data) => inner.replace(toBrowserLocation(to), data),
    go: (delta, triggerListeners) => inner.go(delta, triggerListeners),
    listen: (callback) => inner.listen((to, from, info) => callback(toAppLocation(to), toAppLocation(from), info)),
    createHref: (location) => inner.createHref(toBrowserLocation(location)),
    destroy: () => inner.destroy(),
  };
}

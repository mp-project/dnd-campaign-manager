import { QueryObserver, type QueryClient } from "@tanstack/vue-query";
import { computed, readonly, ref, type Ref, watchEffect } from "vue";

import { type ApiData, api, unwrap } from "@/core/api/client";
import { cachePolicy } from "@/core/api/cachePolicy";
import { globalKey } from "@/core/api/queryClient";
import { applySeasonIcons } from "@/core/seasonal/icons";

/** A decoration the site can show (`GET /seasonal-theme`). */
export type SeasonalTheme = NonNullable<ApiData<"getSeasonalTheme">["theme"]>;

/** The name `<html data-season>` carries and decorations are catalogued under. */
export type Season = Lowercase<SeasonalTheme>;

const DECOR_KEY = "questaria.seasonalDecor";

const shown = ref<SeasonalTheme | null>(null);
const wanted = ref(readWanted());
const season = computed<Season | null>(() =>
  shown.value && wanted.value ? (shown.value.toLowerCase() as Season) : null,
);

/**
 * The account's choice as this browser last saw it, so the public pages (which never load the
 * profile) follow it too. Without storage the decoration shows.
 */
function readWanted(): boolean {
  try {
    return localStorage.getItem(DECOR_KEY) !== "0";
  } catch {
    return true;
  }
}

function prerendering(): boolean {
  return (window as { __QUESTARIA_PRERENDER__?: boolean }).__QUESTARIA_PRERENDER__ === true;
}

let installed = false;

/**
 * Mirrors the season on `<html data-season>` and the page's icons, and asks which one the site shows, again on every
 * window focus, so an administrator's switch reaches open pages. Called after the
 * first paint: the decoration is an extra that never holds the page, never asked while
 * prerendering (saved pages stay without it), and a failed answer shows none.
 */
export function startSeason(queryClient: QueryClient): void {
  if (installed) return;
  installed = true;

  watchEffect(() => {
    if (season.value) document.documentElement.dataset.season = season.value;
    else delete document.documentElement.dataset.season;
    applySeasonIcons(season.value);
  });

  if (prerendering()) return;

  const observer = new QueryObserver(queryClient, {
    queryKey: globalKey("seasonal-theme"),
    queryFn: async (): Promise<SeasonalTheme | null> => (await unwrap(api.GET("/api/v1/seasonal-theme"))).theme,
    ...cachePolicy("live"),
  });
  observer.subscribe((result) => {
    if (result.isSuccess) shown.value = result.data;
    else if (result.isError) shown.value = null;
  });
}

/**
 * The account's `seasonalDecor` from the profile, remembered for the public pages. A signed-out
 * browser keeps the last account's choice: it is a look, nothing private.
 */
export function setUserSeasonalDecor(value: boolean): void {
  wanted.value = value;
  rememberWanted(value);
}

/** Without storage the choice lasts until the page is reloaded. */
function rememberWanted(value: boolean): void {
  try {
    localStorage.setItem(DECOR_KEY, value ? "1" : "0");
  } catch {
    return;
  }
}

/** The season whose decoration shows now (the site runs one and the account wants it), else null. */
export function useSeason(): Readonly<Ref<Season | null>> {
  return readonly(season);
}

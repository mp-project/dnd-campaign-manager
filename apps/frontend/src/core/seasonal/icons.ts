import type { Season } from "@/core/seasonal/season";
import { WINTER_ICONS } from "@/core/seasonal/winter/art";

/** Each season's browser icons, by the `href` of the usual one in `index.html`. */
const SEASON_ICONS: Record<Season, Readonly<Record<string, string>>> = { winter: WINTER_ICONS };

/** Swaps the page's icons (favicon, touch icon) for the season's, and back once it ends. */
export function applySeasonIcons(season: Season | null): void {
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]')) {
    const usual = (link.dataset.usualHref ??= link.getAttribute("href") ?? "");
    link.setAttribute("href", (season && SEASON_ICONS[season][usual]) || usual);
  }
}

import { type Season, useSeason } from "@/core/seasonal/season";
import { WINTER_ART } from "@/core/seasonal/winter/art";

/** The site's drawn pictures a season paints over (same size and composition as the usual one). */
export type SeasonalArt =
  | "heroDragon"
  | "etchedHills"
  | "hillsPath"
  | "riverTown"
  | "forestEdge"
  | "coast"
  | "castleRuin"
  | "signpost"
  | "footerRuins"
  | "headFeatures"
  | "headStorylines"
  | "headMaps"
  | "headEncounters"
  | "headArticles";

/** Each season's version of a picture; a picture it leaves out stays as it is. */
const SEASON_ART: Record<Season, Partial<Record<SeasonalArt, string>>> = { winter: WINTER_ART };

/**
 * The picture to show for `art` while a season shows, else `original`. Call it in the template, so
 * the picture follows the season.
 */
export function useSeasonalArt(): (art: SeasonalArt, original: string) => string {
  const season = useSeason();
  return (art, original) => (season.value && SEASON_ART[season.value][art]) || original;
}

import castleRuin from "./assets/castle-ruin.webp";
import coast from "./assets/coast.webp";
import etchedHills from "./assets/etched-hills.webp";
import footerRuins from "./assets/footer-ruins.webp";
import forestEdge from "./assets/forest-edge.webp";
import headArticles from "./assets/head-articles.webp";
import headEncounters from "./assets/head-encounters.webp";
import headFeatures from "./assets/head-features.webp";
import headMaps from "./assets/head-maps.webp";
import headStorylines from "./assets/head-storylines.webp";
import heroDragon from "./assets/hero-dragon.webp";
import hillsPath from "./assets/hills-path.webp";
import riverTown from "./assets/river-town.webp";
import signpost from "./assets/signpost.webp";

/**
 * The winter versions of the site's pictures: snow, frost, a fire bowl at the dragon's ruin. The
 * candlelit rooms of the public page heads (character sheet, sessions, tools) stay as they are
 * and get no snow; the templates' still life has no winter picture yet.
 */
export const WINTER_ART = {
  heroDragon,
  etchedHills,
  hillsPath,
  riverTown,
  forestEdge,
  coast,
  castleRuin,
  signpost,
  footerRuins,
  headFeatures,
  headStorylines,
  headMaps,
  headEncounters,
  headArticles,
};

const ICONS = `${import.meta.env.BASE_URL}seasonal/winter/`;

/** The dragon Q with a cap of snow (`public/seasonal/winter`), by the usual icon's `href`. */
export const WINTER_ICONS: Readonly<Record<string, string>> = {
  "/favicon.ico": `${ICONS}favicon.ico`,
  "/favicon.svg": `${ICONS}favicon.svg`,
  "/android-chrome-192x192.png": `${ICONS}android-chrome-192x192.png`,
  "/apple-touch-icon.png": `${ICONS}apple-touch-icon.png`,
};

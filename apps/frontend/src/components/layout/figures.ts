import bard from "./assets/figures/bard.webp";
import cartographer from "./assets/figures/cartographer.webp";
import scribe from "./assets/figures/scribe.webp";
import tinkerer from "./assets/figures/tinkerer.webp";

/**
 * A figure that leans on a card: its picture ends in a straight cut below the chest, the forearms
 * lie along it and the hands hang below. `lean` is that cut's height as a share of the picture's
 * width, so a figure `w` wide sits `w × lean` above the card's top edge.
 */
export type LeaningFigure = { src: string; lean: number };

/** The figures of the public pages, measured at the last row as wide as the body. */
export const FIGURES = {
  cartographer: { src: cartographer, lean: 424 / 720 },
  bard: { src: bard, lean: 385 / 720 },
  scribe: { src: scribe, lean: 393 / 720 },
  tinkerer: { src: tinkerer, lean: 428 / 720 },
} as const satisfies Record<string, LeaningFigure>;

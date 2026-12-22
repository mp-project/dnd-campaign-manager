import { computed, type ComputedRef, shallowRef, watch } from "vue";

import type { DrawingPath } from "@/components/base/layeredDrawing";
import type { MessageKey } from "@/core/i18n/keys";
import { type Season, useSeason } from "@/core/seasonal/season";

import { vignetteDrawing } from "./navVignetteArt";

/**
 * The vignettes at the end of the navigation: a drawing in the app's style (`navVignetteArt.ts`) and a
 * quote fitting it. Each names the pages it fits (`pages`: the navigation entry without `campaign-`/`player-`,
 * e.g. `locations`, `marketplace`) and the parts of the app (`themes`) it stands in for where no
 * page asks for it. The navigation shows one fitting the open page, chosen at random whenever the
 * page's entry changes.
 */

/** The parts of the app: the navigation's sections, `home` for the rest. */
export type VignetteTheme = "home" | "world" | "adventure" | "compendium" | "play" | "manage";

export type Vignette = {
  id: string;
  drawing: readonly DrawingPath[];
  quotes: readonly MessageKey[];
  themes: readonly VignetteTheme[];
  pages: readonly string[];
};

export const VIGNETTES: readonly Vignette[] = [
  {
    id: "mountains",
    drawing: vignetteDrawing("mountains"),
    quotes: ["common.shell.vignettes.mountains.1", "common.shell.vignettes.mountains.2", "common.shell.vignettes.mountains.3"],
    themes: ["home", "world"],
    pages: ["dashboard", "locations", "reputation"],
  },
  {
    id: "castle",
    drawing: vignetteDrawing("castle"),
    quotes: ["common.shell.vignettes.castle.1", "common.shell.vignettes.castle.2"],
    themes: ["home", "world"],
    pages: ["dashboard", "locations", "factions", "overview"],
  },
  {
    id: "forest",
    drawing: vignetteDrawing("forest"),
    quotes: ["common.shell.vignettes.forest.1", "common.shell.vignettes.forest.2"],
    themes: ["world"],
    pages: ["locations", "monsters", "species"],
  },
  {
    id: "tower",
    drawing: vignetteDrawing("tower"),
    quotes: ["common.shell.vignettes.tower.1", "common.shell.vignettes.tower.2"],
    themes: ["world", "compendium"],
    pages: ["spells", "classes", "locations", "official"],
  },
  {
    id: "coast",
    drawing: vignetteDrawing("coast"),
    quotes: ["common.shell.vignettes.coast.1", "common.shell.vignettes.coast.2"],
    themes: ["world", "adventure"],
    pages: ["locations", "quests", "marketplace", "discoveries"],
  },
  {
    id: "cave",
    drawing: vignetteDrawing("cave"),
    quotes: ["common.shell.vignettes.cave.1", "common.shell.vignettes.cave.2"],
    themes: ["world", "adventure"],
    pages: ["monsters", "encounters", "locations"],
  },
  {
    id: "scroll",
    drawing: vignetteDrawing("scroll"),
    quotes: ["common.shell.vignettes.scroll.1", "common.shell.vignettes.scroll.2", "common.shell.vignettes.scroll.3"],
    themes: ["adventure", "manage"],
    pages: ["quests", "storylines", "flags", "chronicle", "sharing", "invite"],
  },
  {
    id: "map",
    drawing: vignetteDrawing("map"),
    quotes: ["common.shell.vignettes.map.1", "common.shell.vignettes.map.2"],
    themes: ["adventure", "world"],
    pages: ["quests", "storylines", "locations", "discoveries", "marketplace"],
  },
  {
    id: "book",
    drawing: vignetteDrawing("book"),
    quotes: ["common.shell.vignettes.book.1", "common.shell.vignettes.book.2", "common.shell.vignettes.book.3"],
    themes: ["compendium", "manage", "home"],
    pages: ["rulebook", "spells", "feats", "backgrounds", "classes", "species", "library", "official"],
  },
  {
    id: "potion",
    drawing: vignetteDrawing("potion"),
    quotes: ["common.shell.vignettes.potion.1", "common.shell.vignettes.potion.2"],
    themes: ["compendium"],
    pages: ["items", "spells", "feats"],
  },
  {
    id: "dice",
    drawing: vignetteDrawing("dice"),
    quotes: ["common.shell.vignettes.dice.1", "common.shell.vignettes.dice.2", "common.shell.vignettes.dice.3"],
    themes: ["play", "home"],
    pages: ["characters", "my-character", "sessions", "overview", "rulebook", "dashboard"],
  },
  {
    id: "campfire",
    drawing: vignetteDrawing("campfire"),
    quotes: ["common.shell.vignettes.campfire.1", "common.shell.vignettes.campfire.2", "common.shell.vignettes.campfire.3"],
    themes: ["play", "home"],
    pages: ["sessions", "chronicle", "characters", "overview", "dashboard"],
  },
  {
    id: "market",
    drawing: vignetteDrawing("market"),
    quotes: ["common.shell.vignettes.market.1", "common.shell.vignettes.market.2", "common.shell.vignettes.market.3"],
    themes: ["home"],
    pages: ["marketplace", "items"],
  },
  {
    id: "chest",
    drawing: vignetteDrawing("chest"),
    quotes: ["common.shell.vignettes.chest.1", "common.shell.vignettes.chest.2"],
    themes: ["compendium", "home"],
    pages: ["library", "items", "official", "inbox"],
  },
  {
    id: "quill",
    drawing: vignetteDrawing("quill"),
    quotes: ["common.shell.vignettes.quill.1", "common.shell.vignettes.quill.2"],
    themes: ["manage", "play"],
    pages: ["notes", "inbox", "chronicle", "storylines", "settings"],
  },
  {
    id: "lantern",
    drawing: vignetteDrawing("lantern"),
    quotes: ["common.shell.vignettes.lantern.1", "common.shell.vignettes.lantern.2"],
    themes: ["world", "play"],
    pages: ["npcs", "sessions", "discoveries", "audio"],
  },
  {
    id: "banner",
    drawing: vignetteDrawing("banner"),
    quotes: ["common.shell.vignettes.banner.1", "common.shell.vignettes.banner.2"],
    themes: ["world", "manage"],
    pages: ["factions", "reputation", "settings", "sharing"],
  },
  {
    id: "swords",
    drawing: vignetteDrawing("swords"),
    quotes: ["common.shell.vignettes.swords.1", "common.shell.vignettes.swords.2"],
    themes: ["adventure", "play"],
    pages: ["encounters", "monsters", "characters"],
  },
];

const EVERY_THEME: readonly VignetteTheme[] = ["home", "world", "adventure", "compendium", "play", "manage"];

/** Winter's own vignettes ("Julfest"): while it runs they stand in for every page's. */
const WINTER_VIGNETTES: readonly Vignette[] = [
  {
    id: "winterPass",
    drawing: vignetteDrawing("winterPass"),
    quotes: ["common.shell.vignettes.winterPass.1", "common.shell.vignettes.winterPass.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "winterTavern",
    drawing: vignetteDrawing("winterTavern"),
    quotes: ["common.shell.vignettes.winterTavern.1", "common.shell.vignettes.winterTavern.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "yuleTree",
    drawing: vignetteDrawing("yuleTree"),
    quotes: ["common.shell.vignettes.yuleTree.1", "common.shell.vignettes.yuleTree.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "winterHoard",
    drawing: vignetteDrawing("winterHoard"),
    quotes: ["common.shell.vignettes.winterHoard.1", "common.shell.vignettes.winterHoard.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "solsticeFire",
    drawing: vignetteDrawing("solsticeFire"),
    quotes: ["common.shell.vignettes.solsticeFire.1", "common.shell.vignettes.solsticeFire.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "snowCamp",
    drawing: vignetteDrawing("snowCamp"),
    quotes: ["common.shell.vignettes.snowCamp.1", "common.shell.vignettes.snowCamp.2"],
    themes: EVERY_THEME,
    pages: [],
  },
];

/** Each season's vignettes, standing in for the usual ones while its decoration shows. */
export const SEASON_VIGNETTES: Record<Season, readonly Vignette[]> = { winter: WINTER_VIGNETTES };

const SECTION_THEMES: Readonly<Record<string, VignetteTheme>> = {
  world: "world",
  adventure: "adventure",
  compendium: "compendium",
  play: "play",
  manage: "manage",
};

/** The theme of a navigation section (the overview, the account and pages without one: `home`). */
export function themeOfSection(section: string | null | undefined): VignetteTheme {
  return (section && SECTION_THEMES[section]) || "home";
}

/** The page a navigation entry stands for: `campaign-locations` and `player-locations` are `locations`. */
export function pageOfEntry(entry: string | null | undefined): string {
  return (entry ?? "").replace(/^(campaign|player)-/, "");
}

/**
 * The vignettes fitting a page: those naming it, filled up with its part's while fewer than two do.
 * While a season's decoration shows, its own vignettes on every page instead.
 */
export function poolOf(page: string, theme: VignetteTheme, season: Season | null = null): Vignette[] {
  if (season) return [...SEASON_VIGNETTES[season]];
  const named = VIGNETTES.filter((vignette) => vignette.pages.includes(page));
  if (named.length >= 2) return named;
  return [...named, ...VIGNETTES.filter((vignette) => vignette.themes.includes(theme) && !named.includes(vignette))];
}

export type VignetteChoice = { vignette: Vignette; quote: MessageKey };

/** One of the pool's vignettes with one of its quotes, at random; never the one shown before when there is another. */
export function chooseVignette(
  page: string,
  theme: VignetteTheme,
  before: VignetteChoice | null,
  random: () => number = Math.random,
  season: Season | null = null,
): VignetteChoice {
  const pool = poolOf(page, theme, season);
  const fresh = pool.filter((vignette) => vignette.id !== before?.vignette.id);
  const from = fresh.length ? fresh : pool;
  const vignette = from[Math.floor(random() * from.length)] ?? VIGNETTES[0]!;
  const quote = vignette.quotes[Math.floor(random() * vignette.quotes.length)] ?? vignette.quotes[0]!;
  return { vignette, quote };
}

export type VignettePlace = { page: string; theme: VignetteTheme };

// One choice for the whole tab, so the sidebar and the mobile panel show the same.
const shown = shallowRef<{ key: string; choice: VignetteChoice } | null>(null);

/**
 * The vignette for the open page: chosen anew whenever its navigation entry (or, without one, its
 * part) or the shown season changes. The navigation shows it with a transition and may skip choices made in between.
 */
export function useNavVignette(place: () => VignettePlace): ComputedRef<VignetteChoice> {
  const season = useSeason();
  watch(
    () => `${place().page}|${place().theme}|${season.value ?? ""}`,
    (key) => {
      if (shown.value?.key === key) return;
      const { page, theme } = place();
      shown.value = { key, choice: chooseVignette(page, theme, shown.value?.choice ?? null, Math.random, season.value) };
    },
    { immediate: true },
  );
  return computed(() => shown.value?.choice ?? chooseVignette(place().page, place().theme, null, Math.random, season.value));
}

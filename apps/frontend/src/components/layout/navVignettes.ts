import { computed, type ComputedRef, shallowRef, watch } from "vue";

import type { MessageKey } from "@/core/i18n/keys";

/**
 * The vignettes at the end of the navigation: a line drawing in the app's style and a quote fitting
 * it. Each names the pages it fits (`pages`: the navigation entry without `campaign-`/`player-`,
 * e.g. `locations`, `marketplace`) and the parts of the app (`themes`) it stands in for where no
 * page asks for it. The navigation shows one fitting the open page, chosen at random whenever the
 * page's entry changes.
 */

/** The parts of the app: the navigation's sections, `home` for the rest. */
export type VignetteTheme = "home" | "world" | "adventure" | "compendium" | "play" | "manage";

/**
 * A drawing on a 240 × 80 canvas, ground at y ≈ 74: `lines` drawn strong, `details` thinner,
 * `dashed` as a dashed trail, `fills` as a faint area of the same colour.
 */
type VignetteDrawing = {
  lines: readonly string[];
  details?: readonly string[];
  dashed?: readonly string[];
  fills?: readonly string[];
};

export type Vignette = {
  id: string;
  drawing: VignetteDrawing;
  quotes: readonly MessageKey[];
  themes: readonly VignetteTheme[];
  pages: readonly string[];
};

/** A four-pointed sparkle around (x, y). */
const star = (x: number, y: number, r = 1) =>
  `M${x} ${y - 4 * r}l${r} ${3 * r} ${3 * r} ${r}-${3 * r} ${r}-${r} ${3 * r}-${r}-${3 * r}-${3 * r}-${r} ${3 * r}-${r}Z`;

export const VIGNETTES: readonly Vignette[] = [
  {
    id: "mountains",
    drawing: {
      lines: ["M5 74 69 36 94 50 146 4 202 60 235 46"],
      details: ["M69 36 77 58 92 51M146 4 138 48 156 33 180 60"],
      fills: ["M5 74 69 36 94 50 146 4 202 60 235 46 235 80H5Z"],
    },
    quotes: ["common.shell.vignettes.mountains.1", "common.shell.vignettes.mountains.2", "common.shell.vignettes.mountains.3"],
    themes: ["home", "world"],
    pages: ["dashboard", "locations", "reputation"],
  },
  {
    id: "castle",
    drawing: {
      lines: ["M5 74H80V30H100V44H140V24H160V74H235"],
      details: [
        "M80 30v-6h5v6M90 30v-6h5v6M140 24v-6h5v6M150 24v-6h5v6M104 44v-5h5v5M115 44v-5h5v5M126 44v-5h5v5",
        "M112 74V62a8 8 0 0 1 16 0V74M88 40v8M150 32v8M150 18V6l10 4-10 4",
      ],
      fills: ["M80 74V30H100V44H140V24H160V74Z"],
    },
    quotes: ["common.shell.vignettes.castle.1", "common.shell.vignettes.castle.2"],
    themes: ["home", "world"],
    pages: ["dashboard", "locations", "factions", "overview"],
  },
  {
    id: "forest",
    drawing: {
      lines: ["M5 74H235", "M40 74 58 32 76 74M70 74 92 16 114 74M118 74 134 42 150 74M150 74 172 22 194 74M192 74 206 46 220 74"],
      details: ["M92 30v44M172 34v40M58 44v30M84 52l8-8 8 8M164 56l8-8 8 8"],
      fills: ["M40 74 58 32 76 74ZM70 74 92 16 114 74ZM118 74 134 42 150 74ZM150 74 172 22 194 74ZM192 74 206 46 220 74Z"],
    },
    quotes: ["common.shell.vignettes.forest.1", "common.shell.vignettes.forest.2"],
    themes: ["world"],
    pages: ["locations", "monsters", "species"],
  },
  {
    id: "tower",
    drawing: {
      lines: ["M5 74H100V34l20-26 20 26V74H235"],
      details: ["M100 34h40M115 52v-6a5 5 0 0 1 10 0v6ZM112 74v-9h16v9M120 8V2", `${star(178, 24, 1.4)}${star(198, 38)}${star(58, 26)}`],
      fills: ["M100 74V34l20-26 20 26V74Z"],
    },
    quotes: ["common.shell.vignettes.tower.1", "common.shell.vignettes.tower.2"],
    themes: ["world", "compendium"],
    pages: ["spells", "classes", "locations", "official"],
  },
  {
    id: "coast",
    drawing: {
      lines: ["M5 62q15-8 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0", "M92 52h56l-8 10h-40Z", "M120 52V12"],
      details: ["M120 16q24 16 0 32M120 22q-16 10 0 24M20 72q15-6 30 0t30 0t30 0t30 0t30 0t30 0M120 12l10 3-10 3"],
      fills: ["M120 16q24 16 0 32ZM92 52h56l-8 10h-40Z"],
    },
    quotes: ["common.shell.vignettes.coast.1", "common.shell.vignettes.coast.2"],
    themes: ["world", "adventure"],
    pages: ["locations", "quests", "marketplace", "discoveries"],
  },
  {
    id: "cave",
    drawing: {
      lines: ["M5 74C40 74 52 20 120 20S200 74 235 74"],
      details: ["M95 74V58a25 22 0 0 1 50 0V74", "M40 64l8-7 7 7M180 64l10-9 9 9M104 74l4-8 4 8M130 74l3-6 3 6"],
      fills: ["M5 74C40 74 52 20 120 20S200 74 235 74Z", "M95 74V58a25 22 0 0 1 50 0V74Z"],
    },
    quotes: ["common.shell.vignettes.cave.1", "common.shell.vignettes.cave.2"],
    themes: ["world", "adventure"],
    pages: ["monsters", "encounters", "locations"],
  },
  {
    id: "scroll",
    drawing: {
      lines: ["M70 18h100M70 62h100", "M58 14a6 4 0 0 0 12 0a6 4 0 0 0-12 0M58 66a6 4 0 0 0 12 0a6 4 0 0 0-12 0M58 14v52M70 14v52"],
      details: [
        "M170 14a6 4 0 0 0 12 0a6 4 0 0 0-12 0M170 66a6 4 0 0 0 12 0a6 4 0 0 0-12 0M170 14v52M182 14v52",
        "M84 30h72M84 38h64M84 46h70M84 54h40",
      ],
      fills: ["M70 18h100v44H70Z"],
    },
    quotes: ["common.shell.vignettes.scroll.1", "common.shell.vignettes.scroll.2", "common.shell.vignettes.scroll.3"],
    themes: ["adventure", "manage"],
    pages: ["quests", "storylines", "flags", "chronicle", "sharing", "invite"],
  },
  {
    id: "map",
    drawing: {
      lines: ["M30 20l40-8 40 8 40-8v52l-40 8-40-8-40 8Z", "M184 46a16 16 0 1 0 32 0a16 16 0 1 0-32 0"],
      details: ["M70 12v52M110 20v52", "M126 34l8 8M134 34l-8 8", "M200 32l4 14-4 14-4-14Z"],
      dashed: ["M44 56q18-22 36-8t42-14"],
      fills: ["M30 20l40-8 40 8 40-8v52l-40 8-40-8-40 8Z"],
    },
    quotes: ["common.shell.vignettes.map.1", "common.shell.vignettes.map.2"],
    themes: ["adventure", "world"],
    pages: ["quests", "storylines", "locations", "discoveries", "marketplace"],
  },
  {
    id: "book",
    drawing: {
      lines: ["M120 24C100 14 70 14 46 20V66c24-6 54-6 74 4 20-10 50-10 74-4V20C170 14 140 14 120 24Z", "M120 24V70"],
      details: ["M58 32q24-4 50 2M58 42q24-4 50 2M58 52q24-4 50 2M132 34q26-6 50-2M132 44q26-6 50-2M132 54q26-6 50-2"],
      fills: ["M120 24C100 14 70 14 46 20V66c24-6 54-6 74 4 20-10 50-10 74-4V20C170 14 140 14 120 24Z"],
    },
    quotes: ["common.shell.vignettes.book.1", "common.shell.vignettes.book.2", "common.shell.vignettes.book.3"],
    themes: ["compendium", "manage", "home"],
    pages: ["rulebook", "spells", "feats", "backgrounds", "classes", "species", "library", "official"],
  },
  {
    id: "potion",
    drawing: {
      lines: ["M112 6h16M115 6v18Q92 34 92 52q0 20 28 20t28-20q0-18-23-28V6"],
      details: [
        "M96 46q12 6 24 0t24 0",
        "M112 58a3 3 0 1 0 6 0a3 3 0 1 0-6 0M126 52a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
        `${star(70, 34, 1.4)}${star(170, 26)}`,
      ],
      fills: ["M96 46q12 6 24 0t24 0q4 4 4 6q0 20-28 20t-28-20q0-2 4-6Z"],
    },
    quotes: ["common.shell.vignettes.potion.1", "common.shell.vignettes.potion.2"],
    themes: ["compendium"],
    pages: ["items", "spells", "feats"],
  },
  {
    id: "dice",
    drawing: {
      lines: ["M140 6l30 17v34l-30 17-30-17V23Z", "M62 48l16-7 16 7v18l-16 7-16-7Z"],
      details: [
        "M140 22 120 50h40ZM140 6v16M110 23l10 27M170 23l-10 27M110 57l10-7M170 57l-10-7M140 74 120 50M140 74l20-24",
        "M62 48l16 7 16-7M78 55v18",
      ],
      fills: ["M140 6l30 17v34l-30 17-30-17V23Z", "M62 48l16-7 16 7v18l-16 7-16-7Z"],
    },
    quotes: ["common.shell.vignettes.dice.1", "common.shell.vignettes.dice.2", "common.shell.vignettes.dice.3"],
    themes: ["play", "home"],
    pages: ["characters", "my-character", "sessions", "overview", "rulebook", "dashboard"],
  },
  {
    id: "campfire",
    drawing: {
      lines: ["M20 74h200", "M92 72l56-12M92 60l56 12", "M120 60c-16-8-14-24-2-38 0 10 6 14 9 7 9 12 10 24-7 31"],
      details: ["M120 56c-6-4-5-10 0-16 2 6 6 6 4 12", `${star(54, 22)}${star(180, 18, 1.4)}${star(200, 38)}${star(76, 36, 0.7)}`],
      fills: ["M120 60c-16-8-14-24-2-38 0 10 6 14 9 7 9 12 10 24-7 31Z"],
    },
    quotes: ["common.shell.vignettes.campfire.1", "common.shell.vignettes.campfire.2", "common.shell.vignettes.campfire.3"],
    themes: ["play", "home"],
    pages: ["sessions", "chronicle", "characters", "overview", "dashboard"],
  },
  {
    id: "market",
    drawing: {
      lines: ["M20 74h200", "M76 74V34M164 74V34", "M66 34l10-18h88l10 18Z"],
      details: [
        "M66 34q9 8 18 0t18 0t18 0t18 0t18 0t18 0M98 16l-4 18M120 16v18M142 16l4 18",
        "M84 74V56h72v18M96 56a6 6 0 0 1 12 0M120 56a6 6 0 0 1 12 0",
        "M190 66a6 3 0 1 0 12 0a6 3 0 1 0-12 0M192 60a6 3 0 1 0 12 0a6 3 0 1 0-12 0M44 74V60h14v14",
      ],
      fills: ["M66 34l10-18h88l10 18Z"],
    },
    quotes: ["common.shell.vignettes.market.1", "common.shell.vignettes.market.2", "common.shell.vignettes.market.3"],
    themes: ["home"],
    pages: ["marketplace", "items"],
  },
  {
    id: "chest",
    drawing: {
      lines: ["M76 40h88v32H76Z", "M76 40q0-22 44-22t44 22"],
      details: ["M76 52h88M98 20v52M142 20v52", "M114 46h12v10h-12ZM120 56v4", `${star(64, 22, 1.2)}${star(180, 16)}${star(186, 40, 0.8)}`],
      fills: ["M76 40h88v32H76ZM76 40q0-22 44-22t44 22Z"],
    },
    quotes: ["common.shell.vignettes.chest.1", "common.shell.vignettes.chest.2"],
    themes: ["compendium", "home"],
    pages: ["library", "items", "official", "inbox"],
  },
  {
    id: "quill",
    drawing: {
      lines: ["M52 30h88l-8 40H44Z", "M150 70c4-20 20-46 52-64-6 22-20 42-44 56"],
      details: ["M62 42h60M60 50h54M58 58h40", "M150 70l20-30M158 62q10-2 16-12", "M176 68a8 5 0 1 0 16 0a8 5 0 1 0-16 0M180 64v-6h8v6"],
      fills: ["M150 70c4-20 20-46 52-64-6 22-20 42-44 56Z"],
    },
    quotes: ["common.shell.vignettes.quill.1", "common.shell.vignettes.quill.2"],
    themes: ["manage", "play"],
    pages: ["notes", "inbox", "chronicle", "storylines", "settings"],
  },
  {
    id: "lantern",
    drawing: {
      lines: ["M104 26h32l-4 40h-24Z", "M112 26q8-14 16 0", "M100 66h40"],
      details: [
        "M120 12v-6M112 26v40M128 26v40",
        "M120 38c-5 6-5 12 0 16 5-4 5-10 0-16",
        "M20 74h70M150 74h70M60 74l8-10h12l6 10M170 74l6-12h10l8 12",
      ],
      fills: ["M120 38c-5 6-5 12 0 16 5-4 5-10 0-16Z", "M104 26h32l-4 40h-24Z"],
    },
    quotes: ["common.shell.vignettes.lantern.1", "common.shell.vignettes.lantern.2"],
    themes: ["world", "play"],
    pages: ["npcs", "sessions", "discoveries", "audio"],
  },
  {
    id: "banner",
    drawing: {
      lines: ["M80 74V8M160 74V8", "M80 12h34v40l-17-8-17 8ZM126 12h34v40l-17-8-17 8Z"],
      details: ["M97 22l5 8-5 8-5-8ZM143 22l5 8-5 8-5-8Z", "M60 74h40M140 74h40", "M77 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M157 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0"],
      fills: ["M80 12h34v40l-17-8-17 8ZM126 12h34v40l-17-8-17 8Z"],
    },
    quotes: ["common.shell.vignettes.banner.1", "common.shell.vignettes.banner.2"],
    themes: ["world", "manage"],
    pages: ["factions", "reputation", "settings", "sharing"],
  },
  {
    id: "swords",
    drawing: {
      lines: ["M78 70 158 10M162 70 82 10"],
      details: [
        "M88 52l10 12M152 52l-10 12M78 70l-6 4M162 70l6 4",
        "M120 24c-18 0-24 6-24 6v18c0 14 24 24 24 24s24-10 24-24V30s-6-6-24-6Z",
        "M120 36v24M110 46h20",
      ],
      fills: ["M120 24c-18 0-24 6-24 6v18c0 14 24 24 24 24s24-10 24-24V30s-6-6-24-6Z"],
    },
    quotes: ["common.shell.vignettes.swords.1", "common.shell.vignettes.swords.2"],
    themes: ["adventure", "play"],
    pages: ["encounters", "monsters", "characters"],
  },
];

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

/** The vignettes fitting a page: those naming it, filled up with its part's while fewer than two do. */
export function poolOf(page: string, theme: VignetteTheme): Vignette[] {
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
): VignetteChoice {
  const pool = poolOf(page, theme);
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
 * part) changes. The navigation shows it with a transition and may skip choices made in between.
 */
export function useNavVignette(place: () => VignettePlace): ComputedRef<VignetteChoice> {
  watch(
    () => `${place().page}|${place().theme}`,
    (key) => {
      if (shown.value?.key === key) return;
      const { page, theme } = place();
      shown.value = { key, choice: chooseVignette(page, theme, shown.value?.choice ?? null) };
    },
    { immediate: true },
  );
  return computed(() => shown.value?.choice ?? chooseVignette(place().page, place().theme, null));
}

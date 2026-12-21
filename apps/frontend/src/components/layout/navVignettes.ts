import { computed, type ComputedRef, shallowRef, watch } from "vue";

import type { MessageKey } from "@/core/i18n/keys";
import { type Season, useSeason } from "@/core/seasonal/season";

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

const EVERY_THEME: readonly VignetteTheme[] = ["home", "world", "adventure", "compendium", "play", "manage"];

/** Winter's own vignettes ("Julfest"): while it runs they stand in for every page's. */
const WINTER_VIGNETTES: readonly Vignette[] = [
  {
    id: "winterPass",
    drawing: {
      lines: [
        "M1 74H239",
        "M41 74 87 18 115 56 131 61 162 25 198 74",
      ],
      details: [
        "M74 34l9 3 6-7 11 6M151 38l7-1 5 7 9-5",
        "M120 59q6-5 12 0M123 56q3-4 6 0M125 53q1-3 3 0",
        "M112 21q0 4 4 4-4 0-4 4 0-4-4-4 4 0 4-4zM134 9q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5zM150 15q0 3 3 3-3 0-3 3 0-3-3-3 3 0 3-3z",
      ],
      dashed: ["M112 74c11-4 20-9 13-13"],
    },
    quotes: ["common.shell.vignettes.winterPass.1", "common.shell.vignettes.winterPass.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "winterTavern",
    drawing: {
      lines: [
        "M1 74H239",
        "M78 53 119 23 162 53ZM86 53v21m68-21v21",
        "M91 43q12-8 22-18 5-6 10-2l28 22",
        "M144 40V26h8v20",
        "M122 74V63a7 7 0 0 1 14 0v11",
        "M96 57h12v12H96zM154 55h15v3",
        "M164 58h10v9h-10z",
      ],
      details: [
        "M102 57v12m-6-6h12M88 53v4m3-4v3m57-3v4M166 58v-3m6 3v-3",
        "M147 22c-4-3 4-5 0-8m3 5c5-3 3-5 2-7m1 9c4-2 5-4 4-6",
        "M55 74q8-10 21 0m102 0q8-7 17 0",
      ],
    },
    quotes: ["common.shell.vignettes.winterTavern.1", "common.shell.vignettes.winterTavern.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "yuleTree",
    drawing: {
      lines: [
        "M1 74H239",
        "M120 17 105 36h30zm-11 19-9 14h40l-9-14m5 14 13 16H91l13-16m16 16v8",
        "M67 66l12-21 12 21H67zm12 0v8m72-8 12-21 12 21h-24zm12 0v8",
      ],
      details: [
        "M125 11a5 5 0 1 0-10 0 5 5 0 1 0 10 0zm-8.5-3.5 7 7m0-7-7 7",
        "M110 36v-4h3v4m18 14v-4h3v4m4 16v-4h3v4",
        "M111.5 30q-2-1 0-4 2 3 0 4zm21 14q-2-1 0-4 2 3 0 4zm7 16q-2-1 0-4 2 3 0 4z",
        "M118 30v-6l4 2-4 1m5 20v-6l3 2-3 1m-13 18 2-5 2 5m5 0v-5l4 3v-3",
      ],
    },
    quotes: ["common.shell.vignettes.yuleTree.1", "common.shell.vignettes.yuleTree.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "winterHoard",
    drawing: {
      lines: [
        "M1 74H239",
        "M82 61q-9-21 16-28 13-4 25 4 22 4 28 20 9 2 17 7 4 4 10 2-7 8-20 1-13-4-27-1l-20 4-12-2",
        "M82 52l-7-4 2 9-9-3 5 8-5 7q4 5 15 1l8-5",
        "M91 53q6-20 35-30l-9 14 12 9-12 1-5 9-7-4",
        "M84 74q7-7 17-9m35 1q8 2 12 8",
        "M100 58h13v9h-13zm12-5h10v8h-9",
        "M131 48h9q0 7-4.5 7T131 48zm4.5 7v5m-3 0h6",
      ],
      details: [
        "M103 32q7-4 13-4m9 12q14 2 20 10m-64 12q2 2 4 0M106 58v9m11-14v8",
        "M121 71h5m5 0h3M89 23h1m36-8h1m30 19h1",
      ],
    },
    quotes: ["common.shell.vignettes.winterHoard.1", "common.shell.vignettes.winterHoard.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "solsticeFire",
    drawing: {
      lines: [
        "M1 74H239",
        "M63 74v-23l10-2 3 25m13 0 2-33 10-2 3 35m30 0 3-35 11 1 3 34m14 0 2-28 10 2 2 26m7 0 2-17h8l2 17",
        "M88 34l61-2 4 8-67 1z",
        "M110 65q-3-5 2-12l3 5q-1-8 5-17 1 10 5 14l3-4q7 12 0 15",
        "m109 67 21 5m-20 0 21-5",
      ],
      details: [
        "M107 33a13 13 0 0 1 26 0m-13-22V7m-12 8-2-3m26 3 2-3m-34 11-4-1m43 1 4-1",
        "M116 66q-2-4 3-10 0 4 4 6 2 3-1 4m-10-19v-2m16 3 1-2m-5-3v-1",
      ],
    },
    quotes: ["common.shell.vignettes.solsticeFire.1", "common.shell.vignettes.solsticeFire.2"],
    themes: EVERY_THEME,
    pages: [],
  },
  {
    id: "snowCamp",
    drawing: {
      lines: [
        "M1 74H239",
        "M50 74 81 36 109 74M81 36l-1 38m1-38 16 1 26 37",
        "M129 67q-5-5 0-12l2 5 4-10q0 7 4 11 1 3-2 6m-11 1 16 5m-15 0 14-5",
        "M174 74V46q0-9-9-8l-3 4v5m-5 4 5-4 5 4-1 10h-8z",
        "M60 74v-7q0-4 4-4h4q4 0 4 4v7",
      ],
      details: [
        "M57 63q12-12 19-25 3-4 8-3l11 1m-32 31h6m-3-4v-3m34 14-9-19m-4 4 7-3",
        "M45 74q5-7 12 0m128 0q7-7 16 0M157 52h10m-5 1v6",
        "M151 13a9 9 0 1 0 10 12 8 8 0 0 1-10-12zM113 19q0 4 4 4-4 0-4 4 0-4-4-4 4 0 4-4zM169 17q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5z",
      ],
    },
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

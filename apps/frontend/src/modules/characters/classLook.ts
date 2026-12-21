import type { FullCharacter } from "./api";

/** The look a class gives the sheet's banner: its glow and a line drawing on a 240 × 120 canvas. */
export type ClassLook = {
  glow: string;
  /** Drawn strong. */
  lines: readonly string[];
  /** Drawn thinner. */
  details: readonly string[];
};

/** A four-pointed star around (x, y). */
const star = (x: number, y: number, r: number) =>
  `M${x} ${y - 4 * r}l${r} ${3 * r} ${3 * r} ${r}-${3 * r} ${r}-${r} ${3 * r}-${r}-${3 * r}-${3 * r}-${r} ${3 * r}-${r}Z`;
/** Straight rays around (x, y) between two radii. */
const rays = (x: number, y: number, from: number, to: number, count: number) =>
  Array.from({ length: count }, (_, index) => {
    const angle = (index * 2 * Math.PI) / count;
    const at = (radius: number) => `${(x + Math.cos(angle) * radius).toFixed(1)} ${(y + Math.sin(angle) * radius).toFixed(1)}`;
    return `M${at(from)}L${at(to)}`;
  }).join("");
/** A sword through (x, y), turned by `degrees` from upright: blade and guard, then fuller and grip. */
function sword(x: number, y: number, degrees: number): [string, string] {
  const angle = (degrees * Math.PI) / 180;
  const at = (dx: number, dy: number) =>
    `${(x + dx * Math.cos(angle) - dy * Math.sin(angle)).toFixed(1)} ${(y + dx * Math.sin(angle) + dy * Math.cos(angle)).toFixed(1)}`;
  return [
    `M${at(0, -56)}L${at(5, -46)} ${at(5, 24)} ${at(-5, 24)} ${at(-5, -46)}ZM${at(-15, 24)}L${at(15, 24)}`,
    `M${at(0, -42)}L${at(0, 16)}M${at(-2, 24)}L${at(-2, 40)} ${at(2, 40)} ${at(2, 24)}M${at(-5, 43)}L${at(5, 43)}`,
  ];
}
const FIGHTER_SWORDS = [sword(156, 60, 40), sword(156, 60, -40)] as const;
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0`;

const LOOKS: Record<string, ClassLook> = {
  barbarian: {
    glow: "var(--color-class-barbarian)",
    lines: [
      "M150 112C126 100 122 78 136 58c3 12 9 16 14 18-5-26 6-46 28-62-3 20 8 30 18 42 4-5 5-11 4-18 16 18 20 48 2 66-5 5-11 7-17 8",
      "M158 112c-10-10-8-24 4-36 2 9 6 12 11 16 8 7 8 14 2 20",
    ],
    details: ["M96 112c-9-6-11-15-5-24 2 6 5 8 8 9-2-10 2-18 10-24 0 10 6 14 9 20M218 30l3-8M112 44l-3-7M206 14l1-5M126 26l-2-5"],
  },
  bard: {
    glow: "var(--color-class-bard)",
    lines: ["M134 24c-22 18-26 60 22 84 48-24 44-66 22-84-4 10-10 14-22 14s-18-4-22-14Z", "M134 24c-6-6-14-4-14 4M178 24c6-6 14-4 14 4"],
    details: ["M146 40v58M153 40v63M159 40v63M166 40v58M128 46h56", "M208 60v22M208 60l12-4v20M204 84a4 3 0 1 0 4-2M216 78a4 3 0 1 0 4-2M100 40v18M96 60a4 3 0 1 0 4-2"],
  },
  cleric: {
    glow: "var(--color-class-cleric)",
    lines: [circle(156, 60, 22), rays(156, 60, 30, 46, 12)],
    details: [rays(156, 60, 52, 58, 24), "M156 46v28M147 55h18"],
  },
  druid: {
    glow: "var(--color-class-druid)",
    lines: ["M156 114C154 84 158 60 172 20", "M160 70c-22 2-34-8-38-26 20 0 34 8 38 26ZM166 48c4-18 18-26 38-24-4 18-18 26-38 24Z"],
    details: ["M160 70c-10-8-20-16-38-26M166 48c12-10 22-16 38-24M157 92c-16 4-28-2-34-14 16-4 28 2 34 14ZM158 86c10-14 24-16 38-8-8 14-24 16-38 8Z", star(102, 30, 1.2), star(216, 64, 1)],
  },
  fighter: {
    glow: "var(--color-class-fighter)",
    lines: FIGHTER_SWORDS.map(([blade]) => blade),
    details: FIGHTER_SWORDS.map(([, grip]) => grip),
  },
  monk: {
    glow: "var(--color-class-monk)",
    lines: ["M190 30A44 44 0 1 0 200 62", "M112 78c14-12 26-12 40 0s26 12 40 0"],
    details: ["M118 88c12-9 22-9 34 0s22 9 34 0M132 98c8-5 14-5 20 0s12 5 20 0", circle(172, 42, 9)],
  },
  paladin: {
    glow: "var(--color-class-paladin)",
    lines: ["M156 16l30 10v28c0 24-14 38-30 48-16-10-30-24-30-48V26Z", "M120 34c-18-6-32-4-44 6 12 4 18 8 22 16-6 0-10 2-14 6 14 2 24 4 36 0M192 34c18-6 32-4 44 6-12 4-18 8-22 16 6 0 10 2 14 6-14 2-24 4-36 0"],
    details: ["M156 30v54M140 48h32", "M92 44c10 0 18 2 26 8M220 44c-10 0-18 2-26 8"],
  },
  ranger: {
    glow: "var(--color-class-ranger)",
    lines: ["M138 12c44 16 44 80 0 96", "M96 60h108M204 60l-12-7M204 60l-12 7"],
    details: ["M138 12 112 60l26 48M96 60l-8-6M96 60l-8 6M104 60l-8-6M104 60l-8 6", "M214 110V96M214 70l-10 14h5l-8 12h26l-8-12h5Z"],
  },
  rogue: {
    glow: "var(--color-class-rogue)",
    lines: ["M190 20a44 44 0 1 0 26 66 36 36 0 0 1-26-66Z", "M116 16l10 12-4 52h-12l-4-52Z"],
    details: ["M100 82h32M116 82v20M112 104h8M116 28v46", star(206, 34, 1.2), star(222, 56, 0.9)],
  },
  sorcerer: {
    glow: "var(--color-class-sorcerer)",
    lines: ["M158 60c0-8 12-8 12 2s-18 16-28 4 2-36 24-34 36 26 24 48-44 30-64 10", star(158, 60, 2.2)],
    details: [star(112, 34, 1.6), star(208, 24, 1.6), star(214, 92, 1.2), star(104, 92, 1), "M126 26c8-8 18-12 30-12M196 102c-8 5-18 8-28 8"],
  },
  warlock: {
    glow: "var(--color-class-warlock)",
    lines: ["M108 58c22-30 74-30 96 0-22 30-74 30-96 0Z", "M156 40c8 8 8 28 0 36-8-8-8-28 0-36Z"],
    details: [circle(156, 58, 19), "M126 84c-4 12-14 10-14 20M146 92c0 10-8 10-6 20M166 92c0 10 8 10 6 20M186 84c4 12 14 10 14 20M128 30l-6-12M156 24V10M184 30l6-12"],
  },
  wizard: {
    glow: "var(--color-class-wizard)",
    lines: [star(112, 44, 2.4), star(150, 22, 1.8), star(186, 50, 3), star(216, 26, 1.8), star(204, 92, 2), star(142, 86, 1.8)],
    details: ["M118 42l26-17M156 25l22 20M194 45l17-15M188 62l14 22M196 92l-46-5M140 79l-25-27", circle(90, 84, 2), circle(168, 108, 1.6), circle(126, 108, 1.4), circle(226, 64, 1.6)],
  },
};

const OTHER: ClassLook = {
  glow: "var(--color-class-other)",
  lines: ["M80 112 118 60 138 80 172 22 214 88 232 72"],
  details: ["M118 60l6 24 14-4M172 22l-6 42 16-12 16 28", star(130, 26, 1.4), star(212, 34, 1.2)],
};

/** The look of the character's first class; a campaign's copy (`wizard-2`) keeps that of its source. */
export function classLookOf(character: Pick<FullCharacter, "progress">): ClassLook {
  const code = character.progress.classes[0]?.code ?? "";
  return LOOKS[code] ?? LOOKS[code.replace(/-\d+$/, "")] ?? OTHER;
}

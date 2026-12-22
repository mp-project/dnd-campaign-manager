/**
 * The app's drawings in layers (navigation vignettes, class banners), shown by `LayeredDrawing.vue`.
 * A drawing is a stack of layers: later ones cover what lies behind them, tones give shadow and depth.
 */

/**
 * How a layer is drawn. Lines: `L` strong, `D` fine, `H` hair, each optionally filled with a tone, `0`
 * (the ground, covers what is behind) to `3` (lightest); `N` is a tone without a line.
 * `C` fills in the line's colour, `K` draws in the ground's colour, `D-` is dashed.
 * Gold: `G` filled, `G2` filled brighter, `S` line, `S2` stronger line, `S-` dashed.
 */
type DrawingInk = `${"L" | "D" | "H"}${"" | Tone}` | `N${Tone}` | "C" | "K" | "D-" | "G" | "G2" | "S" | "S2" | "S-";
type Tone = 0 | 1 | 2 | 3;

export type DrawingLayer = readonly [ink: DrawingInk, d: string];

/** One path to render: `stroke` draws itself when a drawing comes in, `fill` and `dashed` fade in. */
export type DrawingPath = { kind: "stroke" | "fill" | "dashed"; look: string; d: string };

type Point = readonly [x: number, y: number];

/** Rounds to one decimal. */
const round = (value: number) => Math.round(value * 10) / 10;

/** Circle or ellipse around (x, y). */
export const el = (x: number, y: number, a: number, b = a) =>
  `M${round(x - a)} ${y}a${a} ${b} 0 1 0 ${round(2 * a)} 0a${a} ${b} 0 1 0 ${round(-2 * a)} 0Z`;

/** Four-pointed sparkle around (x, y). */
export const spark = (x: number, y: number, r = 1) =>
  `M${x} ${round(y - 4 * r)}Q${x} ${y} ${round(x + 3.4 * r)} ${y}Q${x} ${y} ${x} ${round(y + 4 * r)}Q${x} ${y} ${round(x - 3.4 * r)} ${y}Q${x} ${y} ${x} ${round(y - 4 * r)}Z`;

/** Moves, scales and turns a path; it may only hold absolute M, L, Q, C and Z with `x y` pairs. */
export const tf = (d: string, x: number, y: number, scale = 1, degrees = 0, mirror = 1) => {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, px: string, py: string) => {
    const u = Number(px) * scale * mirror;
    const v = Number(py) * scale;
    return `${round(x + u * cos - v * sin)} ${round(y + u * sin + v * cos)}`;
  });
};

/** Closed outline of round bumps through the points, clockwise: foliage, seals. */
export const bumps = (points: readonly Point[], roundness = 0.56) =>
  `${points
    .map(([x, y], index) => {
      const [nextX, nextY] = points[(index + 1) % points.length]!;
      const r = round(Math.hypot(nextX - x, nextY - y) * roundness);
      return `${index ? "" : `M${x} ${y}`}A${r} ${r} 0 0 1 ${nextX} ${nextY}`;
    })
    .join("")}Z`;

/** Battlements from `left` to `right` at height y. */
export const cren = (left: number, right: number, y: number, merlons: number, height = 3) => {
  const width = (right - left) / (2 * merlons - 1);
  let d = `M${left} ${y}`;
  for (let index = 0; index < merlons; index += 1) {
    d += `V${round(y - height)}H${round(left + (2 * index + 1) * width)}V${y}`;
    if (index < merlons - 1) d += `H${round(left + (2 * index + 2) * width)}`;
  }
  return d;
};

const PINE_SIDE: readonly Point[] = [[0, 1], [0.5, 0.68], [0.24, 0.68], [0.78, 0.4], [0.36, 0.4], [1, 0.12], [0.12, 0.12], [0.12, 0]];

/** One side of a pine as line points; `side` -1 mirrors it. */
const pineSide = (x: number, y: number, height: number, side: 1 | -1) =>
  PINE_SIDE.map(([a, b]) => `${round(x + side * a * height * 0.3)} ${round(y - b * height)}`);

const pineShape = (x: number, y: number, height: number) =>
  `M${[...pineSide(x, y, height, 1), ...pineSide(x, y, height, -1).reverse()].join("L")}Z`;

/** A pine standing on (x, y), its right side in shadow. */
export const pine = (x: number, y: number, height: number, tone: 0 | 1 = 1): DrawingLayer[] => [
  [`D${tone}`, pineShape(x, y, height)],
  [tone ? "N2" : "N1", `M${pineSide(x, y, height, 1).join("L")}L${x} ${y}Z`],
];

/** Pines in the distance, as `[x, height]`: a tone without lines. */
export const farPines = (y: number, ...trees: readonly Point[]): DrawingLayer[] =>
  trees.map(([x, height]) => ["N1", pineShape(x, y, height)]);

export const flame = (x: number, y: number, scale = 1): DrawingLayer[] => [["G", tf("M0 0Q-3.4 -2.6 0 -8.5Q3.4 -2.6 0 0Z", x, y, scale)]];

export const candle = (x: number, y: number, height: number, width: number): DrawingLayer[] => [
  ["D0", `M${x - width / 2} ${y}V${y - height}q${width / 2} 1.6 ${width} 0V${y}Z`],
  ["N2", `M${x + 0.4} ${y}V${y - height + 0.8}l${width / 2 - 0.4}-.8V${y}Z`],
  ["H", `M${x - width / 2 + 1.2} ${y - height + 1}v${round(height * 0.4)}M${x} ${y - height + 0.8}v-2.4`],
  ...flame(x, y - height - 1.4, 0.85),
];

/** A hooded traveller standing on (x, y). */
export const traveller = (x: number, y: number, scale: number, mirror = 1): DrawingLayer[] => [
  ["D2", tf("M-4.6 0Q-5 -9 -2.4 -13Q-3.4 -18 0.4 -19.4Q3.8 -18 2.8 -13.4Q5.4 -8 5 0Z", x, y, scale, 0, mirror)],
  ["N0", tf("M0.8 -17.4Q3 -16.6 2.4 -14.2Q0.4 -14.4 0.8 -17.4Z", x, y, scale, 0, mirror)],
  ["H", tf("M0.6 -12.6Q-0.6 -6 0.2 -0.6M-2 -10Q-3 -5 -2.6 -1", x, y, scale, 0, mirror)],
];

export const birds = (x: number, y: number): DrawingLayer[] => [
  ["H", `M${x} ${y}q2.6-3 4.4 0q2.4-3 5-.6M${x + 12} ${y + 5}q2-2.4 3.4 0q2-2.4 4-.4`],
];

export const moon = (x: number, y: number, r: number): DrawingLayer[] => [
  ["D1", `M${x} ${y - r}A${r} ${r} 0 1 0 ${x + r} ${round(y + r * 0.35)}A${round(r * 0.82)} ${round(r * 0.82)} 0 0 1 ${x} ${y - r}Z`],
];

export const tuft = (...xs: readonly number[]): DrawingLayer[] => [
  ["H", xs.map((x) => `M${x} 74l-1.6-3.6M${x + 1} 74v-4.6M${x + 2} 74l1.8-3.2`).join("")],
];

/** A sword with its guard at (x, y), pointing up before it is turned. */
export const sword = (x: number, y: number, degrees: number, scale: number, blade = 52): DrawingLayer[] => {
  const place = (d: string) => tf(d, x, y, scale, degrees);
  return [
    ["L0", place(`M-2.4 0L-2.4 ${6 - blade}L0 ${-blade}L2.4 ${6 - blade}L2.4 0Z`)],
    ["N3", place(`M0 0L0 ${-blade}L2.4 ${6 - blade}L2.4 0Z`)],
    ["H", place(`M0 -4L0 ${8 - blade}`)],
    ["L1", place("M-9 -1.2Q-10.4 2.4 -8 3Q0 1 8 3Q10.4 2.4 9 -1.2Q0 -2.4 -9 -1.2Z")],
    ["D2", place("M-1.7 2.4L1.7 2.4L1.7 13L-1.7 13Z")],
    ["H", place("M-1.7 5.4L1.7 4.2M-1.7 8.2L1.7 7M-1.7 11L1.7 9.8")],
    ["D1", place("M0 12.6Q3.4 13 3.2 16Q3 18.8 0 18.8Q-3 18.8 -3.2 16Q-3.4 13 0 12.6Z")],
  ];
};

export const glint = (...sparks: readonly (readonly [x: number, y: number, r: number])[]): DrawingLayer[] => [
  ["G", sparks.map(([x, y, r]) => spark(x, y, r)).join("")],
];

/** A circle as curves, so `tf` can place it. */
export const ring = (x: number, y: number, r: number) => {
  const k = round(r * 0.55);
  return `M${round(x - r)} ${y}C${round(x - r)} ${round(y - k)} ${round(x - k)} ${round(y - r)} ${x} ${round(y - r)}C${round(x + k)} ${round(y - r)} ${round(x + r)} ${round(y - k)} ${round(x + r)} ${y}C${round(x + r)} ${round(y + k)} ${round(x + k)} ${round(y + r)} ${x} ${round(y + r)}C${round(x - k)} ${round(y + r)} ${round(x - r)} ${round(y + k)} ${round(x - r)} ${y}Z`;
};

/** The point at an angle on a circle around (x, y). */
const polar = (x: number, y: number, radius: number, degrees: number) => {
  const angle = (degrees * Math.PI) / 180;
  return `${round(x + Math.cos(angle) * radius)} ${round(y + Math.sin(angle) * radius)}`;
};

/** Pointed rays around (x, y), from their foot at `inner` to their tip at `outer`. */
export const sunRays = (x: number, y: number, inner: number, outer: number, count: number, turn: number) =>
  Array.from({ length: count }, (_, index) => {
    const angle = turn + (index * 360) / count;
    const half = 130 / count;
    return `M${polar(x, y, inner, angle - half)}L${polar(x, y, outer, angle)}L${polar(x, y, inner, angle + half)}Z`;
  }).join("");

/** Short straight strokes around (x, y) between two radii. */
export const dashes = (x: number, y: number, inner: number, outer: number, count: number) =>
  Array.from({ length: count }, (_, index) => {
    const angle = (index * 360) / count;
    return `M${polar(x, y, inner, angle)}L${polar(x, y, outer, angle)}`;
  }).join("");

/** Snowflakes as `[x, y, radius]`. */
export const snow = (...flakes: readonly (readonly [x: number, y: number, r: number])[]): DrawingLayer[] => [
  ["H", flakes.map(([x, y, r]) => [30, 90, 150].map((angle) => `M${polar(x, y, r, angle)}L${polar(x, y, r, angle + 180)}`).join("")).join("")],
];

const isTone = (layer: DrawingLayer | undefined) => layer?.[0].startsWith("N") ?? false;

/**
 * The paths of a drawing in painting order. Lines are paths of their own, so they can draw themselves;
 * a shape's line comes after the tones that follow the shape, which would cut into it otherwise.
 */
export function pathsOf(layers: readonly DrawingLayer[]): DrawingPath[] {
  const paths: DrawingPath[] = [];
  let outline: DrawingPath | null = null;
  layers.forEach(([ink, d], index) => {
    const line = /^[LDH]/.test(ink) && !ink.endsWith("-");
    const tone = /^[LDHN](\d)$/.exec(ink)?.[1];
    if (tone) paths.push({ kind: "fill", look: `tone-${tone}`, d });
    if (line) outline = { kind: "stroke", look: `line-${ink.charAt(0)}`, d };
    else if (ink.endsWith("-")) paths.push({ kind: "dashed", look: `ink-${ink.charAt(0)}`, d });
    else if (ink.startsWith("S")) paths.push({ kind: "stroke", look: `ink-${ink}`, d });
    else if (!tone) paths.push({ kind: "fill", look: `ink-${ink}`, d });
    if (outline && !(tone && isTone(layers[index + 1]))) {
      paths.push(outline);
      outline = null;
    }
  });
  return paths;
}

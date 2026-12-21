import { gsap } from "../gsap";

type Point = [x: number, y: number];

const DURATION = 0.75;
/** Where the fold runs to, in degrees below the horizontal: steep at the corner, flatter as the page comes over. */
const ANGLE = { from: 52, to: 24 };

/** The part of a polygon before (`side` -1) or behind (`side` 1) the line `normal · point = distance`. */
function cut(polygon: Point[], [nx, ny]: Point, distance: number, side: 1 | -1): Point[] {
  const depth = ([x, y]: Point) => side * (x * nx + y * ny - distance);
  return polygon.flatMap((point, index) => {
    const next = polygon[(index + 1) % polygon.length]!;
    const [here, there] = [depth(point), depth(next)];
    const kept: Point[] = here >= 0 ? [point] : [];
    if (here >= 0 !== there >= 0) {
      const share = here / (here - there);
      kept.push([point[0] + (next[0] - point[0]) * share, point[1] + (next[1] - point[1]) * share]);
    }
    return kept;
  });
}

const path = (points: Point[]) =>
  points.length > 2 ? `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})` : "polygon(0 0,0 0,0 0)";

/** The shapes of a page turned so far (`progress` 0 to 1) from its top left to its bottom right corner. */
export function turnedPage(width: number, height: number, progress: number) {
  const angle = ((ANGLE.from + (ANGLE.to - ANGLE.from) * progress) * Math.PI) / 180;
  const normal: Point = [Math.cos(angle), Math.sin(angle)];
  const fold = progress * (width * normal[0] + height * normal[1]);
  const page: Point[] = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  const back = cut(page, normal, fold, -1).map(([x, y]): Point => {
    const distance = 2 * (fold - x * normal[0] - y * normal[1]);
    return [x + distance * normal[0], y + distance * normal[1]];
  });
  return { rest: cut(page, normal, fold, 1), back, fold, degrees: 90 + (angle * 180) / Math.PI };
}

function layer(panel: HTMLElement): HTMLElement {
  const element = document.createElement("div");
  Object.assign(element.style, {
    position: "absolute",
    left: `${panel.offsetLeft}px`,
    top: `${panel.offsetTop}px`,
    width: `${panel.offsetWidth}px`,
    height: `${panel.offsetHeight}px`,
    pointerEvents: "none",
  });
  return element;
}

const shade = (percent: number, color = "navy-950") => `color-mix(in srgb, var(--color-${color}) ${percent}%, transparent)`;
const warm = (percent: number) => shade(percent, "gold");

/**
 * Turns a panel over like the page of a book and uncovers what lies below it. Its back is drawn
 * beside it in the same parent; a gradient at the angle of the fold measures from the page's corner,
 * so the distance of the fold places the light on it.
 */
export function turnPage(panel: HTMLElement): gsap.core.Timeline {
  const [width, height] = [panel.offsetWidth, panel.offsetHeight];
  const below = layer(panel);
  const lifted = layer(panel);
  const back = document.createElement("div");
  back.style.height = "100%";
  lifted.style.filter = `drop-shadow(0 2px 14px ${shade(45)})`;
  lifted.append(back);
  panel.before(below);
  panel.after(lifted);

  const state = { progress: 0 };
  const draw = () => {
    const { rest, back: turned, fold, degrees } = turnedPage(width, height, state.progress);
    const at = (offset: number) => `${(fold + offset).toFixed(1)}px`;
    panel.style.clipPath = path(rest);
    back.style.clipPath = path(turned);
    back.style.background = [
      `linear-gradient(${degrees}deg, ${warm(70)} ${at(0)}, ${warm(22)} ${at(26)}, transparent ${at(60)}, ${warm(24)} ${at(190)}, ${warm(12)} ${at(420)})`,
      "var(--color-parchment)",
    ].join(",");
    below.style.background = `linear-gradient(${degrees}deg, transparent ${at(-110)}, ${shade(30)} ${at(0)})`;
  };
  draw();
  return gsap.timeline({ paused: true }).to(state, { progress: 1, duration: DURATION, ease: "power1.inOut", onUpdate: draw });
}

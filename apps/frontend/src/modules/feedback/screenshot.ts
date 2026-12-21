/** Draws the page as a picture in the browser itself, without asking to share the screen. */
const SVG_NS = "http://www.w3.org/2000/svg";
/** Marks an overlay that isn't part of the page (the report's own dialog). */
export const OUTSIDE_PICTURE = "data-outside-picture";
/** Pages with more elements leave out what lies below the view, or drawing takes many seconds. */
const HEAVY_PAGE = 4000;
const QUALITY = 0.85;

/** The sprite's symbols by address; html2canvas draws each svg on its own and can't follow `<use>` into another file. */
async function symbolsOf(addresses: Iterable<string>): Promise<Map<string, Element>> {
  const symbols = new Map<string, Element>();
  for (const file of new Set([...addresses].map((address) => address.split("#")[0] as string))) {
    const response = await fetch(file);
    if (!response.ok) continue;
    const sprite = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
    for (const symbol of sprite.querySelectorAll("symbol[id]")) symbols.set(`${file}#${symbol.id}`, symbol);
  }
  return symbols;
}

function inlineIcons(page: Document, symbols: ReadonlyMap<string, Element>): void {
  for (const use of page.querySelectorAll("svg use[href]")) {
    const symbol = symbols.get(use.getAttribute("href") ?? "");
    const svg = use.closest("svg");
    if (!symbol || !svg) continue;
    const group = page.createElementNS(SVG_NS, "g");
    for (const child of symbol.children) group.append(page.importNode(child, true));
    use.replaceWith(group);
    svg.setAttribute("color", page.defaultView?.getComputedStyle(svg).color ?? "currentColor");
  }
}

/**
 * The visible part of the page as a canvas. `OUTSIDE_PICTURE` inside an overlay leaves that overlay
 * out. Pictures of other origins come along where they allow it, else they stay empty.
 */
export async function drawPage(): Promise<HTMLCanvasElement> {
  const uses = [...document.querySelectorAll("svg use[href]")].map((use) => use.getAttribute("href") ?? "");
  const [{ default: html2canvas }, symbols] = await Promise.all([import("html2canvas-pro"), symbolsOf(uses)]);
  const outside = [...document.body.children].filter((child) => child.querySelector(`[${OUTSIDE_PICTURE}]`));
  const heavy = document.getElementsByTagName("*").length > HEAVY_PAGE;
  const { innerWidth: width, innerHeight: height } = window;

  return html2canvas(document.body, {
    useCORS: true,
    logging: false,
    scale: width < 768 ? Math.min(window.devicePixelRatio, 2) : 1,
    width,
    height,
    windowWidth: width,
    windowHeight: height,
    ignoreElements: (element) =>
      outside.includes(element) || (heavy && element.matches("tr, li, article") && element.getBoundingClientRect().top > height * 1.5),
    onclone: (page) => {
      page.documentElement.setAttribute("data-picture", "");
      inlineIcons(page, symbols);
    },
  });
}

/** A blacked-out area, in shares of the picture. */
export type Redaction = { x: number; y: number; width: number; height: number };

/**
 * The picture as a file, with the areas painted over for good. JPEG where the browser can't write
 * WebP: it would answer a PNG, many times larger.
 */
export async function pictureOf(source: HTMLCanvasElement, redactions: readonly Redaction[]): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  context.drawImage(source, 0, 0);
  context.fillStyle = "black";
  for (const { x, y, width, height } of redactions) {
    context.fillRect(x * canvas.width, y * canvas.height, width * canvas.width, height * canvas.height);
  }
  const encoded = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));
  const webp = await encoded("image/webp");
  const picture = webp?.type === "image/webp" ? webp : await encoded("image/jpeg");
  if (!picture) throw new Error("The picture could not be written");
  return picture;
}

/**
 * What the layouts of the template PDFs are built of (`template-character-sheet.ts`,
 * `template-sheets.ts`): their styles, the marked boxes form fields go over, and the frames. Which
 * fields there are is said by `sheets.ts`; the build compares both. Frames are drawn as vectors once
 * the page is laid out (`drawFrames`), since their shapes depend on their size.
 */
import type { SheetField, SheetSection } from "../src/modules/guides/templates/sheets.ts";

export type Look = { size?: number; align?: "center"; style?: string; className?: string };

export type SheetTexts = {
  /** A text of the sheet, `<section>.title` or `<section>.fields.<field>`. */
  sheet: (key: string) => string;
  /** A text of the page frame, `guides.templatePage.<key>`. */
  page: (key: string) => string;
  /** A name of the rules, `common.rules.<key>`. */
  rule: (key: string) => string;
  title: string;
  logo: string;
  escape: (text: string) => string;
  section: (id: string) => SheetSection;
  /** The rules or conditions a section of the game master screen explains, as HTML. */
  rules: (id: string) => string;
};

export const SHEET_STYLES = `
  .page { padding: 9mm 10mm 7.5mm; }
  .page main { gap: 2.6mm; }
  .page footer { padding-top: 1.4mm; }
  .page .row { display: flex; gap: 2.6mm; min-height: 0; }
  .page .stack { display: flex; flex-direction: column; gap: 2.6mm; min-width: 0; min-height: 0; }
  .page .fill { flex: 1 1 0; min-height: 0; min-width: 0; }
  [data-frame] { position: relative; }
  [data-frame] > svg.frame { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  [data-frame] > :not(svg.frame) { position: relative; }
  .page .slot { min-width: 0; }
  .page .lined { border-bottom: 0.2mm solid var(--color-sepia); }
  .page .tint { background: var(--color-parchment-card); border-radius: 0.7mm; box-shadow: inset 0 0 0 0.15mm var(--color-line); }
  .caption { font-family: Cinzel, serif; font-weight: 700; font-size: 6.6pt; line-height: 1.15; letter-spacing: 0.02em; text-align: center; color: var(--color-heading); text-transform: uppercase; }
  .tiny { font-size: 5.8pt; line-height: 1.2; color: var(--color-ink-2); }
  .panel { display: flex; flex-direction: column; padding: 2.4mm 3mm 2.2mm; min-width: 0; }
  .panel > .caption { padding-bottom: 1.3mm; font-size: 7.6pt; color: var(--color-brand); }
  .pip { width: 3.4mm; height: 3.4mm; border: 0.3mm solid var(--color-ink); border-radius: 50%; background: white; flex: none; }
  .diamond { width: 3.4mm; height: 3.4mm; flex: none; background: no-repeat center / contain url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M10 1 19 10 10 19 1 10Z' fill='white' stroke='%23a8864f' stroke-width='1.8'/%3E%3C/svg%3E"); }

  .banner { height: 15mm; padding: 2mm 8mm 1.8mm; display: flex; flex-direction: column; justify-content: flex-end; }
  .facts { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 0.8mm 2.5mm; padding: 2.4mm 4mm 1.8mm; }
  .facts > div { display: flex; flex-direction: column; }
  .facts .slot { flex: 1; min-height: 5mm; }

  .band { background: var(--color-parchment-sunk); border-radius: 2.5mm; padding: 1.8mm 1.4mm; }
  .crest { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 3.6mm 0.8mm 0; }
  .crest .caption { font-size: 4.2pt; letter-spacing: 0; }
  .crest .modifier { flex: 1; width: 13mm; min-height: 7mm; }
  .medal { width: 9.5mm; height: 6.6mm; display: flex; padding: 1.1mm 1.4mm; margin-bottom: -0.6mm; }
  .medal .slot { flex: 1; }

  .pill { display: flex; align-items: center; gap: 2.4mm; height: 9.4mm; padding: 0 3.5mm 0 1.4mm; }
  .pill .round { width: 11.5mm; height: 9.4mm; flex: none; display: flex; padding: 1.7mm; }
  .pill .round .slot { flex: 1; }
  .pill .caption { flex: 1; text-align: left; }

  .checked { flex: 1; display: grid; grid-auto-rows: minmax(4.6mm, 1fr); }
  .checked > div { display: grid; align-items: center; column-gap: 1.2mm; }
  .checked .name { font-size: 7.4pt; line-height: 1.05; white-space: nowrap; }
  .checked .name small { font-size: 5.8pt; color: var(--color-ink-3); }
  .checked .tint { height: 4.3mm; }
  .legend { display: flex; justify-content: center; gap: 4mm; padding-top: 1mm; }
  .legend span { display: flex; align-items: center; gap: 1mm; }
  .legend .pip, .legend .diamond { width: 2.4mm; height: 2.4mm; }

  .shield { width: 31mm; height: 33mm; display: flex; flex-direction: column; align-items: center; padding: 5mm 3mm 10.5mm; }
  .shield .caption { font-size: 5.5pt; letter-spacing: 0; }
  .shield .slot { flex: 1; width: 18mm; }
  .tile { flex: 1; min-width: 0; height: 26mm; align-self: center; display: flex; flex-direction: column; align-items: center; padding: 4.5mm 2mm 4.6mm; }
  .tile .slot { flex: 1; width: 16mm; }
  .extra { display: flex; align-items: center; gap: 1mm; }
  .extra .tint { width: 7mm; height: 3.7mm; }
  .points { display: grid; grid-template-columns: 1.35fr 1fr 1fr; height: 16.5mm; }
  .points > div { display: flex; flex-direction: column; gap: 0.8mm; padding: 0 1.5mm; }
  .points > div + div { border-left: 0.2mm solid var(--color-gold-soft); }
  .points .caption { font-size: 5.4pt; letter-spacing: 0; }
  .deaths { display: flex; align-items: center; gap: 1.8mm; }
  .deaths .tiny { width: 14mm; text-align: right; }

  .table6 { flex: 1; display: grid; }
  .table6 > div { display: grid; gap: 1.4mm; align-items: stretch; padding-bottom: 1mm; }
  .page .portrait > .picture { position: absolute; inset: 5mm 5mm 8mm; }
  .cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2mm; }
  .card { display: flex; flex-direction: column; gap: 0.8mm; padding: 1.8mm 3mm 2mm; }
  .card .tiny { display: block; padding-top: 0.3mm; }
  .portrait { display: flex; align-items: flex-end; justify-content: center; padding-bottom: 3mm; }
  .coins { width: 19mm; display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center; }
  .coin { width: 17.5mm; height: 17.5mm; display: flex; padding: 5.2mm 2.6mm; }
  .coin .slot { flex: 1; }

  .level { display: flex; flex-direction: column; min-height: 0; }
  .level-head { display: flex; align-items: center; gap: 1.6mm; height: 8.6mm; padding: 0 5mm 0 0; margin-bottom: 0.8mm; }
  .number { width: 9mm; height: 8.6mm; display: flex; align-items: center; justify-content: center; font-family: Cinzel, serif; font-weight: 800; font-size: 12pt; color: var(--color-brand); flex: none; }
  .level-head .caption { flex: 1; text-align: left; }
  .level-head .tint { width: 7mm; height: 4.8mm; }
  .lines { flex: 1; display: grid; grid-auto-rows: 1fr; }
  .lines > div { display: flex; align-items: flex-end; gap: 1.4mm; }
  .lines .pip { width: 3mm; height: 3mm; margin-bottom: 0.4mm; }
  .lines .lined { flex: 1; align-self: stretch; margin-top: 0.4mm; }

  .roomy .tiny { font-size: 7pt; line-height: 1.25; }
  .grid { flex: 1; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 1.6mm 2.5mm; min-height: 0; }
  .grid > div { display: flex; flex-direction: column; min-width: 0; }
  .grid .lined { height: 6.2mm; flex: none; }
  .grid .tiny { padding-top: 0.3mm; }
  .grid .written { gap: 0.6mm; }
  .steps { flex: 1; display: flex; flex-direction: column; gap: 1.8mm; min-height: 0; }
  .step { flex: 1 1 0; display: flex; align-items: center; gap: 2.4mm; min-height: 13mm; }
  .step > .number { width: 11mm; height: 10.5mm; }
  .step > .stack { align-self: stretch; }
  .tile.tall { height: 27mm; padding: 4.5mm 4mm 4mm; }
  .tile.tall .slot { width: 100%; }
  .value { width: 13mm; height: 8.6mm; display: flex; padding: 1.4mm 1.8mm; margin: auto; }
  .value .slot { flex: 1; }`;

/** The building blocks of one sheet, in its language. */
export function sheetParts({ sheet, page, logo, escape, section }: SheetTexts) {
  const text = (key: string) => escape(sheet(key));
  const slot = (name: string, label: string, { size = 10, align, style = "", className = "" }: Look = {}, kind = "line") =>
    `<div class="slot ${className}" data-field="${name}" data-kind="${kind}" data-label="${escape(label)}" data-size="${size}"${align ? ` data-align="${align}"` : ""} style="${style}"></div>`;
  const check = (name: string, label: string, shape: "pip" | "diamond" = "pip") => `<div class="${shape}" data-field="${name}" data-kind="check" data-label="${escape(label)}"></div>`;
  const checks = (name: string, label: string, count: number) => Array.from({ length: count }, (_, index) => check(`${name}.${index + 1}`, `${label} ${index + 1}`)).join("");
  const field = (id: string, look?: Look, kind?: string) => slot(id, sheet(id.replace(".", ".fields.")), look, kind);
  const panel = (id: string, body: string, className = "", style = "") => `<div class="panel ${className}" data-frame="notch" style="${style}"><p class="caption">${text(`${id}.title`)}</p>${body}</div>`;
  const labelled = (id: string, span: number) => `<div style="grid-column:span ${span}">${field(id, { className: "lined" })}<span class="tiny">${text(id.replace(".", ".fields."))}</span></div>`;
  const written = (id: string, style = "", size = 9) =>
    `<div class="stack written" style="gap:0.6mm;${style}"><span class="tiny">${text(id.replace(".", ".fields."))}</span>${field(id, { size, className: "tint fill" }, "area")}</div>`;
  const rowsOf = (id: string): readonly string[] => {
    const found = section(id);
    if (found.kind !== "table") throw new Error(`${id} is no table`);
    return typeof found.rows === "number" ? Array.from({ length: found.rows }, (_, index) => String(index + 1)) : found.rows;
  };
  const head = (first: string, second: string) => `<div class="row" style="align-items:center;justify-content:space-between"><div>${first}</div>${second}</div>`;
  const mark = `<img src="${logo}" alt="Questaria" style="height:9mm">`;

  const picture = (id: string, style = "") => `<div class="portrait" data-frame="portrait" style="${style}"><span class="caption" style="color:var(--color-gold)">${escape(page("portrait"))}</span>
    <div class="picture" data-field="${id}" data-kind="picture" data-label="${escape(page("choosePicture"))}"></div></div>`;

  /** Fields of a section in twelfths: single lines keep their height, the others share the rest by their lines. */
  const grid = (id: string, wanted?: readonly string[]) => {
    const found = section(id);
    if (found.kind !== "fields") throw new Error(`${id} has no fields`);
    const fields = wanted ? wanted.map((name) => found.fields.find((entry) => entry.id === name)!) : found.fields;
    return `<div class="grid" style="grid-template-rows:${rowSizes(fields)}">${fields
      .map((entry) => (entry.lines ? written(`${id}.${entry.id}`, `grid-column:span ${entry.span};min-height:${entry.lines * 4.4 + 3.5}mm`) : labelled(`${id}.${entry.id}`, entry.span)))
      .join("")}</div>`;
  };

  /** A table with a line per row, or a box where a row has several `lines`. */
  const table = (id: string, first?: (row: string, column: string) => string) => {
    const found = section(id);
    if (found.kind !== "table") throw new Error(`${id} is no table`);
    const columns = `grid-template-columns:${found.columns.map((column) => `minmax(0,${column.width}fr)`).join(" ")}`;
    const centred = (width: number) => width <= 2;
    const cell = (row: string, column: { id: string; width: number }) =>
      slot(`${id}.${row}.${column.id}`, `${row}: ${sheet(`${id}.fields.${column.id}`)}`, { size: 9, className: "tint", ...(centred(column.width) && { align: "center" as const }) }, found.lines ? "area" : "line");
    return `<div class="table6" style="grid-template-rows:auto repeat(${rowsOf(id).length},1fr)">
      <div class="tiny" style="${columns};padding-bottom:0.4mm">${found.columns.map((column) => `<span${centred(column.width) ? ' style="text-align:center"' : ""}>${text(`${id}.fields.${column.id}`)}</span>`).join("")}</div>
      ${rowsOf(id).map((row) => `<div style="${columns};min-height:${found.lines ? found.lines * 4.4 + 2 : 6.6}mm">${found.columns.map((column, index) => (index === 0 && first ? first(row, column.id) : cell(row, column))).join("")}</div>`).join("")}</div>`;
  };

  /** A panel holding one long field, whose label is its heading. */
  const single = (id: string, className = "fill", style = "") =>
    `<div class="panel ${className}" data-frame="notch" style="${style}"><p class="caption">${text(id.replace(".", ".fields."))}</p>${field(id, { size: 9, className: "fill" }, "area")}</div>`;

  return { text, slot, check, checks, field, panel, labelled, written, rowsOf, head, mark, picture, grid, table, single };
}

function rowSizes(fields: readonly SheetField[]): string {
  const rows: { used: number; lines: number }[] = [];
  for (const field of fields) {
    let row = rows.at(-1);
    if (!row || row.used + field.span > 12) rows.push((row = { used: 0, lines: 0 }));
    row.used += field.span;
    row.lines = Math.max(row.lines, field.lines ?? 0);
  }
  return rows.map(({ lines }) => (lines ? `minmax(max-content,${lines}fr)` : "max-content")).join(" ");
}

/**
 * Runs in the page: draws each `data-frame` as a vector in the element's own size. The inner line is
 * a wider stroke cut off by the shape and covered by a white one, so it keeps the same distance all
 * the way round, whatever the shape.
 */
export function drawFrames(): void {
  const colour = (name: string) => `var(--color-${name})`;
  const notch = (w: number, h: number, c: number) =>
    `M${c} 0H${w - c}A${c} ${c} 0 0 0 ${w} ${c}V${h - c}A${c} ${c} 0 0 0 ${w - c} ${h}H${c}A${c} ${c} 0 0 0 0 ${h - c}V${c}A${c} ${c} 0 0 0 ${c} 0Z`;
  const ellipse = (w: number, h: number) => `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 1 0 ${h / 2}Z`;
  const shapes: Record<string, (w: number, h: number) => string> = {
    notch: (w, h) => notch(w, h, 7),
    villain: (w, h) => notch(w, h, 7),
    portrait: (w, h) => notch(w, h, 16),
    pill: (w, h) => `M${h / 2} 0H${w - h * 0.4}L${w} ${h / 2}L${w - h * 0.4} ${h}H${h / 2}A${h / 2} ${h / 2} 0 0 1 ${h / 2} 0Z`,
    medal: ellipse,
    coin: ellipse,
    crest: (w, h) => `M0 ${h * 0.08}Q${w * 0.28} ${h * 0.09} ${w / 2} 0Q${w * 0.72} ${h * 0.09} ${w} ${h * 0.08}V${h * 0.66}C${w} ${h * 0.84} ${w * 0.78} ${h * 0.93} ${w / 2} ${h}C${w * 0.22} ${h * 0.93} 0 ${h * 0.84} 0 ${h * 0.66}Z`,
    shield: (w, h) => `M0 ${h * 0.09}Q${w * 0.27} ${h * 0.12} ${w / 2} 0Q${w * 0.73} ${h * 0.12} ${w} ${h * 0.09}V${h * 0.45}C${w} ${h * 0.74} ${w * 0.76} ${h * 0.9} ${w / 2} ${h}C${w * 0.24} ${h * 0.9} 0 ${h * 0.74} 0 ${h * 0.45}Z`,
    hexagon: (w, h) => `M${w / 2} 0L${w} ${h * 0.2}V${h * 0.8}L${w / 2} ${h}L0 ${h * 0.8}V${h * 0.2}Z`,
    arrow: (w, h) => `M0 ${h * 0.06}H${w * 0.82}L${w} ${h / 2}L${w * 0.82} ${h * 0.94}H0L${w * 0.14} ${h / 2}Z`,
    banner: (w, h) => `M0 0H${w}L${w - h * 0.3} ${h / 2}L${w} ${h}H0L${h * 0.3} ${h / 2}Z`,
  };
  const strong = new Set(["shield", "banner", "villain"]);
  for (const [index, element] of [...document.querySelectorAll<HTMLElement>("[data-frame]")].entries()) {
    const kind = element.dataset.frame!;
    const { offsetWidth: width, offsetHeight: height } = element;
    const thick = strong.has(kind) ? 2 : 1.3;
    const gap = thick / 2 + (strong.has(kind) ? 2.2 : 1.8);
    const ring = kind === "coin" ? 3.4 : 0.8;
    const path = `d="${shapes[kind]!(width - thick, height - thick)}" stroke-linejoin="miter"`;
    const inside = `clip-path="url(#frame-${index})" fill="none"`;
    element.insertAdjacentHTML(
      "afterbegin",
      `<svg class="frame" viewBox="${-thick / 2} ${-thick / 2} ${width} ${height}"><clipPath id="frame-${index}"><path ${path}/></clipPath>
        <path ${path} fill="white"/>
        <path ${path} ${inside} stroke="${colour(element.dataset.colour ?? "gold")}" stroke-width="${2 * (gap + ring)}"/>
        <path ${path} ${inside} stroke="white" stroke-width="${2 * gap}"/>
        <path ${path} fill="none" stroke="${colour(strong.has(kind) ? "brand" : "ink")}" stroke-width="${thick}"/></svg>`,
    );
  }
}

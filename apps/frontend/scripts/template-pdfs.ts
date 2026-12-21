/**
 * Makes the PDFs of the public templates (`/vorlagen`, `/en/templates`) from their definitions
 * (`src/modules/guides/templates/sheets.ts`) and the message files: Chromium prints the sheet, then
 * pdf-lib puts a form field over every measured box, so the PDF can be filled in on screen or by
 * hand. Beside each PDF lie `<name>.jpg` (its first page, the page's preview) and `<name>-og.jpg`
 * (the 1200 × 630 link preview).
 *
 * Part of the build (into `dist/downloads`; skipped like prerendering with `PRERENDER=0`). For the
 * dev server: `npm run templates:pdf --workspace @dnd/frontend` writes `public/downloads` (gitignored).
 * A page whose content doesn't fit fails the run.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { type Browser, chromium } from "@playwright/test";
import { SUPPORTED_LOCALES, type Locale } from "@dnd/i18n";
import { drawCheckMark, PDFDocument, PDFDropdown, type PDFField, PDFHexString, PDFName, type PDFPage, rgb, TextAlignment } from "pdf-lib";
import { loadEnv } from "vite";

import { TEMPLATE_EDITIONS, type TemplateEdition, TEMPLATES, templateFile, type TemplateId } from "../src/modules/guides/templates/catalog.ts";
import { characterCalculations } from "../src/modules/guides/templates/characterCalculation.ts";
import { fieldNamesOf, sectionsOf, type Sheet, SHEET_VERSION, type SheetSection, SHEETS } from "../src/modules/guides/templates/sheets.ts";
import { drawFrames, SHEET_STYLES } from "./template-parts.ts";
import { LAYOUTS } from "./template-sheets.ts";

if (process.env.PRERENDER === "0") {
  console.log("templates: skipped (PRERENDER=0)");
  process.exit(0);
}

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}${process.argv[2] ?? "dist"}/downloads/`;
const env = loadEnv("production", root, "VITE_");
const hostname = env.VITE_SITE_URL?.trim() ? new URL(env.VITE_SITE_URL).hostname : "";
const siteHost = hostname.endsWith("localhost") ? "" : hostname;

type Tree = { [key: string]: string | Tree };
const readJson = (path: string) => JSON.parse(readFileSync(`${root}${path}`, "utf8")) as Tree;
const readBase64 = (url: URL | string) => readFileSync(url).toString("base64");
const messages = Object.fromEntries(
  SUPPORTED_LOCALES.map((locale) => [
    locale,
    {
      common: readJson(`src/locales/${locale}/common.json`),
      guides: readJson(`src/modules/guides/locales/${locale}.json`),
      "campaign-settings": readJson(`src/modules/campaign-settings/locales/${locale}.json`),
      ruleset: readJson(`src/modules/ruleset/locales/${locale}.json`),
    } satisfies Tree,
  ]),
) as unknown as Record<Locale, Tree>;

type Texts = (key: string) => string;

function textsOf(locale: Locale): Texts {
  return (key) => {
    const found = lookup(locale, key);
    if (found === undefined) throw new Error(`${locale}: no text "${key}"`);
    return found;
  };
}

function lookup(locale: Locale, key: string): string | undefined {
  const found = key.split(".").reduce<string | Tree | undefined>((tree, part) => (typeof tree === "object" ? tree[part] : undefined), messages[locale]);
  return typeof found === "string" ? found : undefined;
}

/** A text of the rules lookup in the wording of an edition. */
function ruleText(locale: Locale, edition: TemplateEdition, rest: string): string {
  return lookup(locale, `ruleset.editions.${edition}.${rest}`) ?? textsOf(locale)(`ruleset.${rest}`);
}

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const font = (name: string) => readBase64(new URL(import.meta.resolve(`@fontsource-variable/${name}`)));
const logo = `data:image/svg+xml;base64,${readBase64(`${root}public/assets/brand/questaria-logo.svg`)}`;
const logoLight = `data:image/svg+xml;base64,${readBase64(`${root}public/assets/brand/questaria-logo-hell.svg`)}`;

/** Reads the theme's colours from `main.css`, so the sheets follow it. */
const theme = [...readFileSync(`${root}src/styles/main.css`, "utf8").matchAll(/^\s*(--color-[\w-]+):\s*(#[0-9a-f]{6})/gm)].map(([, name, value]) => `${name}:${value};`).join("");

const FONTS = `
  @font-face { font-family: Literata; font-weight: 200 900; src: url(data:font/woff2;base64,${font("literata/files/literata-latin-wght-normal.woff2")}); }
  @font-face { font-family: Cinzel; font-weight: 400 900; src: url(data:font/woff2;base64,${font("cinzel/files/cinzel-latin-wght-normal.woff2")}); }
  :root { ${theme} }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Literata, serif; color: var(--color-ink); -webkit-print-color-adjust: exact; print-color-adjust: exact; }`;

const STYLES = (landscape: boolean) => `${FONTS}
  @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 0; }
  .page { position: relative; width: ${landscape ? 297 : 210}mm; height: ${landscape ? 210 : 297}mm; padding: 11mm 12mm 9mm; overflow: hidden; display: flex; flex-direction: column; break-after: page; background: white; }
  .page:last-child { break-after: auto; }
  .page::before { content: ""; position: absolute; inset: 5mm; border: 0.5mm solid var(--color-gold); border-radius: 2mm; }
  .page::after { content: ""; position: absolute; inset: 6.1mm; border: 0.2mm solid var(--color-gold-soft); border-radius: 1.3mm; }
  h1 { font-family: Cinzel, serif; font-size: 12pt; line-height: 1.15; color: var(--color-brand); }
  main { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 3mm; }
  footer { display: flex; justify-content: space-between; gap: 6mm; padding-top: 2mm; font-size: 7pt; line-height: 1.3; color: var(--color-ink-3); }
  footer span:last-child { white-space: nowrap; }
  .rule { margin-bottom: 2.8mm; }
  .rule h3 { font-size: 10pt; color: var(--color-brand); line-height: 1.3; }
  .rule p, .rule li { font-size: 9pt; line-height: 1.36; }
  .rule p + p, .rule ul { margin-top: 0.7mm; }
  .rule ul { padding-left: 4.6mm; }`;

function richText(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.trim().split("\n");
      return lines.every((entry) => entry.startsWith("- "))
        ? `<ul>${lines.map((entry) => `<li>${escape(entry.slice(2))}</li>`).join("")}</ul>`
        : `<p>${escape(lines.join(" "))}</p>`;
    })
    .join("");
}

type Context = { id: TemplateId; locale: Locale; edition: TemplateEdition; t: Texts };

function rulesHtml(section: SheetSection, { locale, edition, t }: Context): string {
  const rule = (title: string, text: string) => `<div class="rule"><h3>${escape(title)}</h3>${richText(text)}</div>`;
  switch (section.kind) {
    case "rules":
      return section.entries.map((entry) => rule(ruleText(locale, edition, `sections.${entry}.title`), ruleText(locale, edition, `sections.${entry}.text`))).join("");
    case "conditions":
      return section.entries.map((entry) => rule(t(`common.rules.conditions.${entry}`), ruleText(locale, edition, `conditions.${entry}`))).join("");
    default:
      throw new Error(`${section.id} explains no rules`);
  }
}

function sheetHtml(sheet: Sheet, context: Context): string {
  const { t, id, locale, edition } = context;
  const name = t(`guides.templates.${id}.name`) + (id === "dmScreen" ? ` ${edition}` : "");
  const source = id === "dmScreen" ? t(`common.license.srd.${edition === "2014" ? "SRD_5_1" : "SRD_5_2_1"}`) : "";
  const origin = [t("guides.templatePage.footer"), siteHost].filter(Boolean).join(" · ");
  const section = (wanted: string) => sectionsOf(sheet).find((entry) => entry.id === wanted)!;
  const drawn = LAYOUTS[id]({
    sheet: (key) => t(`guides.templates.${id}.sheet.${key}`),
    page: (key) => t(`guides.templatePage.${key}`),
    rule: (key) => t(`common.rules.${key}`),
    title: name,
    logo,
    escape,
    section,
    rules: (wanted) => rulesHtml(section(wanted), context),
  });
  const pages = drawn.map((main, index) => {
    const place = t("guides.templatePage.page").replace("{page}", String(index + 1)).replace("{pages}", String(drawn.length));
    return `<div class="page${id === "characterSheet" ? "" : " roomy"}"><main>${main}</main><footer><span>${escape(origin)}${source && index === drawn.length - 1 ? `<br>${escape(source)}` : ""}</span><span>${escape(place)}</span></footer></div>`;
  });
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><title>${escape(name)}</title><style>${STYLES(!!sheet.landscape)}${SHEET_STYLES}</style></head><body>${pages.join("")}</body></html>`;
}

type Measured = { page: number; name: string; kind: string; label: string; size: number; centred: boolean; x: number; y: number; width: number; height: number };

/** Sheets made at the same time. */
const PARALLEL = 4;
/** CSS pixels to PDF points. */
const POINTS = 72 / 96;
/** The theme's burgundy, for ticked boxes. */
const MARK = rgb(0.36, 0.055, 0.14);
/** Pixels a form field stays inside its box, so the printed border shows. */
const INSET = 1;

function describe(field: PDFField, label: string): void {
  field.acroField.dict.set(PDFName.of("TU"), PDFHexString.fromText(label));
}

/** The rules' abilities as choices of a field, their codes as its values. */
const ABILITY_CODES = ["str", "dex", "con", "int", "wis", "cha"];

/** Makes the PDF calculate the character sheet's values itself, in readers that run its scripts. */
function addCalculations(document: PDFDocument, locale: Locale): void {
  const form = document.getForm();
  const { context } = document;
  const calculations = characterCalculations(locale === "de" ? "," : ".");
  for (const { field, script } of calculations) {
    const action = context.obj({ S: "JavaScript", JS: PDFHexString.fromText(script) });
    form.getTextField(field).acroField.dict.set(PDFName.of("AA"), context.obj({ C: action }));
  }
  form.acroForm.dict.set(PDFName.of("CO"), context.obj(calculations.map(({ field }) => form.getTextField(field).ref)));
}

/**
 * The portrait: a button that shows only the picture chosen for it, and over it a button with its
 * label that is seen on screen but never printed and goes once a picture is chosen. Choosing works in
 * Adobe Reader alone; other readers say so on a click.
 */
function addPicture(document: PDFDocument, page: PDFPage, field: Measured, place: { x: number; y: number; width: number; height: number }, hint: string): void {
  const form = document.getForm();
  const { context } = document;
  const invisible = { borderWidth: 0, borderColor: undefined, backgroundColor: undefined };
  const picture = form.createButton(field.name);
  const choose = form.createButton(`${field.name}Choose`);
  picture.addToPage("", page, { ...place, ...invisible });
  const height = 18;
  choose.addToPage(field.label, page, { x: place.x + place.width / 2 - 55, y: place.y + place.height - height - 6, width: 110, height, borderWidth: 0.8, borderColor: rgb(0.66, 0.525, 0.31), backgroundColor: rgb(1, 1, 1), textColor: MARK });
  choose.setFontSize(9);
  const script = `if (/^(Reader|Exchange)/.test(app.viewerType)) {
  if (this.getField("${field.name}").buttonImportIcon() === 0) this.getField("${field.name}Choose").display = display.hidden;
} else {
  app.alert(${JSON.stringify(hint)}, 3);
}`;
  const action = context.obj({ S: "JavaScript", JS: PDFHexString.fromText(script) });
  for (const [button, printed] of [[picture, true], [choose, false]] as const) {
    describe(button, field.label);
    for (const widget of button.acroField.getWidgets()) {
      widget.dict.set(PDFName.of("F"), context.obj(printed ? 4 : 0));
      widget.dict.set(PDFName.of("A"), action);
    }
  }
  const [widget] = picture.acroField.getWidgets();
  const looks = widget!.getOrCreateAppearanceCharacteristics().dict;
  looks.delete(PDFName.of("BG"));
  looks.set(PDFName.of("TP"), context.obj(1));
  looks.set(PDFName.of("IF"), context.obj({ SW: "A", S: "P" }));
  picture.updateAppearances(form.getDefaultFont(), () => []);
}

async function withFields(printed: Uint8Array, fields: Measured[], { id, locale, edition, t }: Context): Promise<Uint8Array> {
  const document = await PDFDocument.load(printed);
  const form = document.getForm();
  const pages = document.getPages();

  for (const field of fields) {
    const page = pages[field.page]!;
    const place = {
      x: (field.x + INSET) * POINTS,
      y: page.getHeight() - (field.y + field.height - INSET) * POINTS,
      width: (field.width - 2 * INSET) * POINTS,
      height: (field.height - 2 * INSET) * POINTS,
    };
    if (field.kind === "check") {
      const check = form.createCheckBox(field.name);
      check.addToPage(page, { ...place, borderWidth: 0, borderColor: undefined, backgroundColor: undefined, textColor: MARK });
      check.updateAppearances((_, widget) => {
        const { width, height } = widget.getRectangle();
        const on = drawCheckMark({ x: width / 2, y: height / 2, size: height / 2, thickness: 1.4, color: MARK });
        return { normal: { on, off: [] }, down: { on, off: [] } };
      });
      describe(check, field.label);
      continue;
    }
    if (field.kind === "picture") {
      addPicture(document, page, field, place, t("guides.templatePage.pictureHint"));
      continue;
    }
    if (field.kind === "choice") {
      const shown = form.getFieldMaybe(field.name);
      const choice = shown instanceof PDFDropdown ? shown : form.createDropdown(field.name);
      if (field.name === "load.unit") {
        const units = [t("campaign-settings.units.poundsShort"), t("campaign-settings.units.kilogramsShort")];
        choice.setOptions(units);
        choice.select(units[0]!);
      } else {
        choice.acroField.setOptions(ABILITY_CODES.map((ability) => ({ value: PDFHexString.fromText(ability), display: PDFHexString.fromText(t(`common.rules.abilities.${ability}`)) })));
      }
      choice.addToPage(page, { ...place, borderWidth: 0, borderColor: undefined, backgroundColor: undefined });
      choice.setFontSize(field.size);
      describe(choice, field.label);
      continue;
    }
    const text = form.createTextField(field.name);
    text.addToPage(page, { ...place, borderWidth: 0, borderColor: undefined, backgroundColor: undefined });
    if (field.kind === "area") text.enableMultiline();
    if (field.centred) text.setAlignment(TextAlignment.Center);
    text.setFontSize(field.size);
    describe(text, field.label);
  }
  if (id === "characterSheet") addCalculations(document, locale);

  document.setTitle(t(`guides.templates.${id}.meta.title`), { showInWindowTitleBar: true });
  document.setSubject(t(`guides.templates.${id}.meta.description`));
  document.setAuthor("Questaria");
  document.setCreator("Questaria");
  document.setLanguage(locale);
  document.setKeywords([`questaria-template:${id}`, `version:${SHEET_VERSION}`, `edition:${id === "dmScreen" ? edition : "any"}`]);
  return document.save();
}

/** The link preview: the template's name beside its first page on navy. */
function previewHtml(first: Buffer, { id, t }: Context): string {
  return `<!doctype html><html><head><style>${FONTS}
    body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: radial-gradient(ellipse at 80% 30%, color-mix(in srgb, var(--color-gold) 28%, transparent), transparent 60%), var(--color-navy-950); }
    .text { position: absolute; left: 70px; top: 0; bottom: 0; width: 560px; display: flex; flex-direction: column; justify-content: center; gap: 24px; color: var(--color-parchment); }
    .text img { width: 230px; margin-bottom: 14px; }
    h1 { font-family: Cinzel, serif; font-size: 54px; line-height: 1.12; hyphens: manual; }
    p { font-size: 25px; line-height: 1.4; color: var(--color-gold-light); }
    .sheet { position: absolute; left: 690px; top: 60px; width: 480px; transform: rotate(4deg); border-radius: 6px; box-shadow: 0 24px 60px rgb(0 0 0 / 60%); }
  </style></head><body><div class="text"><img src="${logoLight}"><h1>${escape(t(`guides.templates.${id}.name`))}</h1><p>${escape(t(`guides.templates.${id}.subline`))}</p></div><img class="sheet" src="data:image/jpeg;base64,${first.toString("base64")}"></body></html>`;
}

async function make(browser: Browser, id: TemplateId, locale: Locale, edition: TemplateEdition): Promise<void> {
  const sheet = SHEETS[id];
  const context: Context = { id, locale, edition, t: textsOf(locale) };
  const name = templateFile(id, locale, edition);
  const page = await browser.newPage({ viewport: { width: sheet.landscape ? 1123 : 794, height: 1123 }, deviceScaleFactor: 2 });
  try {
    await page.setContent(sheetHtml(sheet, context), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(drawFrames);
    const { fields, overflowing } = await page.evaluate(() => {
      const pages = [...document.querySelectorAll<HTMLElement>(".page")];
      return {
        overflowing: pages.flatMap((sheetPage, index) => {
          const main = sheetPage.querySelector("main")!;
          const limit = main.getBoundingClientRect().bottom + 1;
          const lowest = Math.max(...[...main.querySelectorAll("*")].map((element) => element.getBoundingClientRect().bottom));
          const footer = sheetPage.querySelector("footer")!.getBoundingClientRect().bottom;
          return lowest > limit || footer > sheetPage.getBoundingClientRect().bottom - 20 ? [`page ${index + 1} by ${Math.round(lowest - limit)}px`] : [];
        }),
        fields: pages.flatMap((sheetPage, index) => {
          const from = sheetPage.getBoundingClientRect();
          return [...sheetPage.querySelectorAll<HTMLElement>("[data-field]")].map((element) => {
            const at = element.getBoundingClientRect();
            const { field, kind, label, size, align } = element.dataset;
            const usual = kind === "area" ? 9.5 : 10;
            return { page: index, name: field!, kind: kind!, label: label!, size: Number(size ?? usual), centred: align === "center", x: at.left - from.left, y: at.top - from.top, width: at.width, height: at.height };
          });
        }),
      };
    });
    if (overflowing.length) throw new Error(`${name}: content doesn't fit (${overflowing.join(", ")})`);

    const expected = fieldNamesOf(sheet).sort().join("\n");
    const drawn = [...new Set(fields.map((field) => field.name))].sort().join("\n");
    if (expected !== drawn) throw new Error(`${name}: the sheet's fields differ from its definition`);

    const printed = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
    const finished = await withFields(printed, fields, context);
    const pageCount = (await PDFDocument.load(finished)).getPageCount();
    if (pageCount !== sheet.pages.length) throw new Error(`${name}: ${pageCount} pages instead of ${sheet.pages.length}`);
    writeFileSync(`${out}${name}.pdf`, finished);

    const first = await page.locator(".page").first().screenshot({ type: "jpeg", quality: 82 });
    writeFileSync(`${out}${name}.jpg`, first);
    await page.setViewportSize({ width: 1200, height: 630 });
    await page.setContent(previewHtml(first, context), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    writeFileSync(`${out}${name}-og.jpg`, await page.screenshot({ type: "jpeg", quality: 84, scale: "css" }));
    console.log(`templates: ${name}.pdf (${sheet.pages.length} pages, ${fields.length} fields, ${Math.round(finished.length / 1024)} KiB)`);
  } finally {
    await page.close();
  }
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  const jobs = TEMPLATES.flatMap((template) =>
    SUPPORTED_LOCALES.flatMap((locale) => ("editions" in template ? TEMPLATE_EDITIONS : (["2024"] as const)).map((edition) => ({ id: template.id, locale, edition }))),
  );
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) await make(browser, job.id, job.locale, job.edition);
    }),
  );
} finally {
  await browser.close();
}

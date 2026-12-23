import type { MessageLocale } from "#core/email/locale";

/**
 * The one look of every mail of the app, a letter in the app's frame ("Siegelbrief"): parchment
 * with the golden double frame and the corner ornaments, the logo lying on the parchment, a golden
 * divider, an eyebrow and a display heading, the facts as a small certificate on a lighter card,
 * one burgundy button and the wing seal as signature. Mail clients can't be relied on to say
 * whether they show light or dark, so there is only this light version, marked as such
 * (`color-scheme: light only`). Tables and inline styles, because many clients ignore everything
 * else; the colours are the app's tokens (`apps/frontend/src/styles/main.css`), the pictures PNGs
 * in `apps/frontend/public/assets/mail` (many clients show no SVG). Cinzel and Literata only where
 * the reader has them installed, Georgia elsewhere: the mails load no fonts from third parties. The
 * footer links the imprint and the privacy policy, also for invited persons without an account.
 */
const COLOR = {
  backdrop: "#efe6d6",
  parchment: "#f7f2e9",
  card: "#fbf8f1",
  line: "#d8cdbd",
  ink: "#132c44",
  ink2: "#36516a",
  ink3: "#718092",
  heading: "#101419",
  brand: "#70142e",
  primary: "#5c0e24",
  gold: "#a8864f",
  goldSoft: "#cdb791",
} as const;

const SERIF = "Literata, Georgia, 'Times New Roman', serif";
const DISPLAY = "Cinzel, 'Trajan Pro', Georgia, 'Times New Roman', serif";

/** Pictures of the mails, served by the frontend. */
const EMAIL_ASSETS_PATH = "/assets/mail";

const LAYOUT_TEXT: Record<MessageLocale, { linkFallback: string; footer: string; imprint: string; privacy: string }> = {
  de: {
    linkFallback: "Falls der Knopf nicht funktioniert, kopiere diese Adresse in deinen Browser:",
    footer: "Questaria – Kampagnen und Abenteuer für Pen & Paper",
    imprint: "Impressum",
    privacy: "Datenschutz",
  },
  en: {
    linkFallback: "If the button doesn't work, copy this address into your browser:",
    footer: "Questaria – campaigns and adventures for tabletop roleplaying",
    imprint: "Legal notice",
    privacy: "Privacy",
  },
};

/** The legal pages exist in German only, so every language links the same addresses. */
const LEGAL_PATHS = { imprint: "/impressum", privacy: "/datenschutz" } as const;

type EmailContent = {
  locale: MessageLocale;
  /** Origin of the frontend: the pictures are loaded from there, and the footer names it. */
  siteOrigin: string;
  /** Shown by many clients next to the subject; not visible in the mail itself. */
  preheader: string;
  /** Small line above the heading ("Einladung"). */
  eyebrow: string;
  heading: string;
  /** Plain text, one entry per paragraph, centred below the heading; escaped here. */
  lead: string[];
  /** The facts on the certificate card; the first `emphasis` value is set larger. */
  details?: Array<{ label: string; value: string; emphasis?: boolean }>;
  /** A sentence in italics below the facts (what a role means …). */
  detailNote?: string;
  action?: { label: string; url: string };
  /** A short hint below the button. */
  actionHint?: string;
  /** Closing line below the wing seal. */
  signoff?: string;
  /** Small print at the end (why the reader got the mail …). */
  notes?: string[];
};

/** HTML and plain-text parts of a mail in the app's look. */
export function renderEmail(content: EmailContent): { html: string; text: string } {
  return { html: renderHtml(content), text: renderText(content) };
}

function renderText(content: EmailContent): string {
  const layout = LAYOUT_TEXT[content.locale];
  const lines = [content.heading, "", ...content.lead.flatMap((paragraph) => [paragraph, ""])];

  for (const detail of content.details ?? []) {
    lines.push(`${detail.label}: ${detail.value}`);
  }

  if (content.details?.length) lines.push("");
  if (content.detailNote) lines.push(content.detailNote, "");
  if (content.action) lines.push(`${content.action.label}:`, content.action.url, "");
  if (content.actionHint) lines.push(content.actionHint, "");
  if (content.signoff) lines.push(content.signoff, "");

  for (const note of content.notes ?? []) {
    lines.push(note);
  }

  lines.push(
    "",
    "--",
    layout.footer,
    siteHost(content.siteOrigin),
    `${layout.imprint}: ${legalUrl(content.siteOrigin, "imprint")}`,
    `${layout.privacy}: ${legalUrl(content.siteOrigin, "privacy")}`,
  );

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function renderHtml(content: EmailContent): string {
  const layout = LAYOUT_TEXT[content.locale];
  const asset = (name: string) => escapeHtml(new URL(`${EMAIL_ASSETS_PATH}/${name}`, content.siteOrigin).toString());
  const row = (cell: string) => `<tr><td class="pad" style="${cell}">`;

  const lead = content.lead
    .map(
      (paragraph, index) =>
        `<p style="margin:${index ? "14px" : "0"} 0 0;font-family:${SERIF};font-size:16px;line-height:1.7;color:${COLOR.ink};text-align:center;">${escapeHtml(paragraph)}</p>`,
    )
    .join("\n");

  const details = content.details?.length
    ? `${row("padding:28px 56px 0;")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.card}" style="background-color:${COLOR.card};border:1px solid ${COLOR.line};border-radius:6px;">
      <tr><td style="padding:22px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="stack">${content.details
          .map(
            (detail, index) => `
          <tr>
            <td class="label" width="38%" valign="top" style="padding:${index ? "11px" : "0"} 12px 0 0;font-family:${SERIF};font-size:12px;line-height:1.5;letter-spacing:0.12em;text-transform:uppercase;color:${COLOR.ink3};">${escapeHtml(detail.label)}</td>
            <td class="value" valign="top" style="padding:${index ? "11px" : "0"} 0 0;font-family:${SERIF};font-size:${detail.emphasis ? "17px" : "15px"};line-height:1.5;${detail.emphasis ? "font-weight:700;" : ""}color:${detail.emphasis ? COLOR.heading : COLOR.ink};">${escapeHtml(detail.value)}</td>
          </tr>`,
          )
          .join("")}
        </table>${
          content.detailNote
            ? `
        <p style="margin:18px 0 0;padding-top:16px;border-top:1px solid ${COLOR.line};font-family:${SERIF};font-size:15px;line-height:1.65;font-style:italic;color:${COLOR.ink2};">${escapeHtml(content.detailNote)}</p>`
            : ""
        }
      </td></tr>
    </table>
  </td></tr>`
    : "";

  const action = content.action
    ? `${row("padding:32px 56px 0;")}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
      <tr>
        <td align="center" bgcolor="${COLOR.primary}" style="border-radius:4px;border:1px solid ${COLOR.primary};box-shadow:0 2px 0 ${COLOR.brand};">
          <a href="${escapeHtml(content.action.url)}" target="_blank" style="display:inline-block;min-width:196px;padding:14px 32px;font-family:${SERIF};font-size:17px;font-weight:600;line-height:1.2;color:${COLOR.card};text-decoration:none;letter-spacing:0.01em;">${escapeHtml(content.action.label)}</a>
        </td>
      </tr>
    </table>
  </td></tr>`
    : "";

  const actionHint = content.actionHint
    ? `${row("padding:16px 56px 0;")}<p style="margin:0;font-family:${SERIF};font-size:14px;line-height:1.6;color:${COLOR.ink2};text-align:center;">${escapeHtml(content.actionHint)}</p></td></tr>`
    : "";

  const signoff = content.signoff
    ? `<tr><td align="center" class="pad" style="padding:34px 56px 0;">
    <img src="${asset("siegel.png")}" width="56" height="56" alt="" style="display:block;width:56px;height:56px;border:0;margin:0 auto;">
    <p style="margin:8px 0 0;font-family:${SERIF};font-size:16px;line-height:1.5;font-style:italic;color:${COLOR.ink};">${escapeHtml(content.signoff)}</p>
  </td></tr>`
    : "";

  const smallPrint = [
    content.action
      ? `<p style="margin:0 0 10px;font-family:${SERIF};font-size:13px;line-height:1.6;color:${COLOR.ink3};">${escapeHtml(layout.linkFallback)}<br><a href="${escapeHtml(content.action.url)}" target="_blank" style="color:${COLOR.ink2};word-break:break-all;">${escapeHtml(content.action.url)}</a></p>`
      : "",
    ...(content.notes ?? []).map(
      (note) =>
        `<p style="margin:0 0 10px;font-family:${SERIF};font-size:13px;line-height:1.6;color:${COLOR.ink3};">${escapeHtml(note)}</p>`,
    ),
  ].join("\n");

  const corner = (name: string, vertical: "top" | "bottom", horizontal: "left" | "right") =>
    `<td width="40" height="40" valign="${vertical}" align="${horizontal}" style="width:40px;height:40px;line-height:0;font-size:0;"><img src="${asset(`ecke-${name}.png`)}" width="40" height="40" alt="" style="display:block;width:40px;height:40px;border:0;"></td>`;

  return `<!doctype html>
<html lang="${content.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(content.heading)}</title>
<style>
  :root { color-scheme: light only; supported-color-schemes: light only; }
  body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
  a { color: ${COLOR.primary}; }
  @media (max-width: 620px) {
    .pad { padding-left: 22px !important; padding-right: 22px !important; }
    .h1 { font-size: 24px !important; }
    .stack td.label, .stack td.value { display: block !important; width: auto !important; }
    .stack td.label { padding-bottom: 2px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:${COLOR.backdrop};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COLOR.backdrop};">${escapeHtml(content.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.backdrop}" style="background-color:${COLOR.backdrop};">
  <tr>
    <td align="center" style="padding:36px 12px 28px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;">
        <tr>
          <td bgcolor="${COLOR.parchment}" style="background-color:${COLOR.parchment};background-image:radial-gradient(ellipse at 30% 15%, rgba(255,250,241,0.95), rgba(255,250,241,0) 60%),radial-gradient(ellipse at 85% 95%, rgba(232,220,198,0.45), rgba(232,220,198,0) 55%);border:1px solid ${COLOR.gold};border-radius:6px;padding:5px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${COLOR.goldSoft};border-radius:3px;">
              <tr>${corner("oben-links", "top", "left")}<td style="font-size:0;line-height:0;">&nbsp;</td>${corner("oben-rechts", "top", "right")}</tr>
              <tr><td colspan="3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
  <tr><td align="center" class="pad" style="padding:0 56px 6px;"><img src="${asset("logo.png")}" width="230" height="77" alt="Questaria" style="display:block;width:230px;max-width:100%;height:auto;border:0;"></td></tr>
  ${row("padding:18px 56px 0;")}<img src="${asset("trennlinie.png")}" width="240" height="12" alt="" style="display:block;width:240px;max-width:100%;height:auto;border:0;margin:0 auto;"></td></tr>
  <tr><td align="center" class="pad" style="padding:30px 56px 0;">
    <p style="margin:0 0 10px;font-family:${SERIF};font-size:12px;line-height:1.4;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:${COLOR.brand};">${escapeHtml(content.eyebrow)}</p>
    <h1 class="h1" style="margin:0;font-family:${DISPLAY};font-size:28px;font-weight:700;line-height:1.25;letter-spacing:0.02em;color:${COLOR.heading};">${escapeHtml(content.heading)}</h1>
  </td></tr>
  ${row("padding:22px 56px 0;")}
${lead}
  </td></tr>
${details}
${action}
${actionHint}
${signoff}
  ${row("padding:30px 56px 8px;")}
    <div style="border-top:1px solid ${COLOR.line};padding-top:18px;">
${smallPrint}
    </div>
  </td></tr>
</table>
              </td></tr>
              <tr>${corner("unten-links", "bottom", "left")}<td style="font-size:0;line-height:0;">&nbsp;</td>${corner("unten-rechts", "bottom", "right")}</tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:22px 24px 8px;font-family:${SERIF};font-size:12px;line-height:1.6;color:${COLOR.ink3};">
            ${escapeHtml(layout.footer)}<br>
            <a href="${escapeHtml(content.siteOrigin)}" target="_blank" style="color:${COLOR.ink3};text-decoration:underline;">${escapeHtml(siteHost(content.siteOrigin))}</a><br>
            <a href="${escapeHtml(legalUrl(content.siteOrigin, "imprint"))}" target="_blank" style="color:${COLOR.ink3};text-decoration:underline;">${escapeHtml(layout.imprint)}</a>
            &nbsp;·&nbsp;
            <a href="${escapeHtml(legalUrl(content.siteOrigin, "privacy"))}" target="_blank" style="color:${COLOR.ink3};text-decoration:underline;">${escapeHtml(layout.privacy)}</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function legalUrl(origin: string, page: keyof typeof LEGAL_PATHS): string {
  return new URL(LEGAL_PATHS[page], origin).toString();
}

function siteHost(origin: string): string {
  return new URL(origin).host;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

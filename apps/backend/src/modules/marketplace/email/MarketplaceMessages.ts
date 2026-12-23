import { renderEmail } from "#core/email/layout";
import type { MessageLocale } from "#core/email/locale";

/** What a reviewer decided about a package. */
export type MarketplaceNews = "approved" | "rejected" | "revoked" | "locked";

type MarketplaceMessageInput = {
  news: MarketplaceNews;
  packageTitle: string;
  versionLabel: string | null;
  /** The reviewer's reason (rejections, revoked approvals, locks). */
  reason: string | null;
  /** Where the author's packages open in the app. */
  url: string;
};

type Texts = {
  subject: Record<MarketplaceNews, (title: string) => string>;
  eyebrow: Record<MarketplaceNews, string>;
  heading: Record<MarketplaceNews, string>;
  lead: Record<MarketplaceNews, (title: string, version: string) => string>;
  reason: string;
  redress: (termsUrl: string) => string;
  labels: { package: string; version: string };
  action: string;
  signoff: string;
  why: string;
  pushTitle: Record<MarketplaceNews, string>;
};

/** The texts per language; names arrive unescaped, the layout escapes them. */
const TEXT: Record<MessageLocale, Texts> = {
  de: {
    subject: {
      approved: (title) => `Freigegeben: ${title}`,
      rejected: (title) => `Nicht freigegeben: ${title}`,
      revoked: (title) => `Freigabe zurückgenommen: ${title}`,
      locked: (title) => `Gesperrt: ${title}`,
    },
    eyebrow: { approved: "Marktplatz", rejected: "Marktplatz", revoked: "Marktplatz", locked: "Marktplatz" },
    heading: {
      approved: "Dein Paket ist freigegeben",
      rejected: "Dein Paket wurde nicht freigegeben",
      revoked: "Die Freigabe wurde zurückgenommen",
      locked: "Dein Paket wurde gesperrt",
    },
    lead: {
      approved: (title, version) => `„${title}“ ${version} ist geprüft und steht jetzt im Marktplatz.`,
      rejected: (title, version) => `„${title}“ ${version} wurde geprüft und nicht freigegeben. Eine freigegebene Version davor bleibt im Marktplatz.`,
      revoked: (title, version) => `Die Freigabe von „${title}“ ${version} wurde zurückgenommen.`,
      locked: (title) => `„${title}“ ist im Marktplatz gesperrt und für andere nicht mehr zu sehen.`,
    },
    reason: "Begründung",
    redress: (termsUrl) =>
      `Grundlage der Entscheidung sind unsere Nutzungsbedingungen (${termsUrl}) und, wo die Begründung es nennt, geltendes Recht. Die Entscheidung hat ein Mensch getroffen, ohne automatisierte Mittel. Bist du nicht einverstanden, kannst du innerhalb von sechs Monaten an info@questaria.de widersprechen; wir prüfen die Entscheidung dann erneut. Der Rechtsweg bleibt dir offen.`,
    labels: { package: "Paket", version: "Version" },
    action: "Meine Pakete ansehen",
    signoff: "Viele Grüße aus Questaria",
    why: "Du bekommst diese Nachricht, weil du dieses Paket im Marktplatz veröffentlicht hast.",
    pushTitle: {
      approved: "Paket freigegeben",
      rejected: "Paket nicht freigegeben",
      revoked: "Freigabe zurückgenommen",
      locked: "Paket gesperrt",
    },
  },
  en: {
    subject: {
      approved: (title) => `Approved: ${title}`,
      rejected: (title) => `Not approved: ${title}`,
      revoked: (title) => `Approval withdrawn: ${title}`,
      locked: (title) => `Locked: ${title}`,
    },
    eyebrow: { approved: "Marketplace", rejected: "Marketplace", revoked: "Marketplace", locked: "Marketplace" },
    heading: {
      approved: "Your package is approved",
      rejected: "Your package was not approved",
      revoked: "The approval was withdrawn",
      locked: "Your package was locked",
    },
    lead: {
      approved: (title, version) => `“${title}” ${version} has been reviewed and is now in the marketplace.`,
      rejected: (title, version) => `“${title}” ${version} has been reviewed and was not approved. An approved version before it stays in the marketplace.`,
      revoked: (title, version) => `The approval of “${title}” ${version} was withdrawn.`,
      locked: (title) => `“${title}” is locked in the marketplace and no longer visible to others.`,
    },
    reason: "Reason",
    redress: (termsUrl) =>
      `This decision rests on our terms of use (${termsUrl}) and, where the reason says so, on applicable law. A person made it, without automated means. If you disagree, you can object within six months at info@questaria.de; we will then review the decision again. Your right to go to court remains.`,
    labels: { package: "Package", version: "Version" },
    action: "View my packages",
    signoff: "Best wishes from Questaria",
    why: "You receive this message because you published this package in the marketplace.",
    pushTitle: {
      approved: "Package approved",
      rejected: "Package not approved",
      revoked: "Approval withdrawn",
      locked: "Package locked",
    },
  },
};

/** The legal page whose rules a restriction rests on (German only). */
const TERMS_PATH = "/nutzungsbedingungen";

/**
 * A rejection, a withdrawn approval and a lock restrict the author's content: their message states
 * the grounds and the ways to object (Art. 17 DSA).
 */
function restricts(news: MarketplaceNews): boolean {
  return news !== "approved";
}

export function renderMarketplaceEmail(
  input: MarketplaceMessageInput & { locale: MessageLocale; siteOrigin: string },
): { subject: string; text: string; html: string } {
  const text = TEXT[input.locale];
  const lead = text.lead[input.news](input.packageTitle, input.versionLabel ?? "");
  const rendered = renderEmail({
    locale: input.locale,
    siteOrigin: input.siteOrigin,
    preheader: lead,
    eyebrow: text.eyebrow[input.news],
    heading: text.heading[input.news],
    lead: [
      lead,
      ...(input.reason ? [`${text.reason}: ${input.reason}`] : []),
      ...(restricts(input.news) ? [text.redress(`${input.siteOrigin}${TERMS_PATH}`)] : []),
    ],
    details: [
      { label: text.labels.package, value: input.packageTitle, emphasis: true },
      ...(input.versionLabel ? [{ label: text.labels.version, value: input.versionLabel }] : []),
    ],
    action: { label: text.action, url: input.url },
    signoff: text.signoff,
    notes: [text.why],
  });

  return { subject: text.subject[input.news](input.packageTitle), ...rendered };
}

/** Title and text of the push message, in the reader's language. */
export function marketplacePush(input: MarketplaceMessageInput & { locale: MessageLocale }): { title: string; body: string } {
  return { title: TEXT[input.locale].pushTitle[input.news], body: input.packageTitle };
}

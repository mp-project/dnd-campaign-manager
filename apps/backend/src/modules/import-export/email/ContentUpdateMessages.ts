import { renderEmail } from "#core/email/layout";
import type { MessageLocale } from "#core/email/locale";

type ContentUpdateMessageInput = {
  /** The official package of the campaign's ruleset, or a marketplace package. */
  official: boolean;
  campaignName: string;
  /** The package's title, or for the official package the ruleset's name. */
  sourceTitle: string;
  versionLabel: string;
  /** What changed, as the release or version names it. */
  note: string | null;
  /** Where the campaign's updates open in the app. */
  url: string;
};

type Texts = {
  subject: (source: string) => string;
  eyebrow: string;
  heading: string;
  lead: (official: boolean, source: string, version: string, campaign: string) => string;
  note: string;
  labels: { campaign: string; source: string; version: string };
  action: string;
  signoff: string;
  why: string;
  pushTitle: string;
};

/** The texts per language; names arrive unescaped, the layout escapes them. */
const TEXT: Record<MessageLocale, Texts> = {
  de: {
    subject: (source) => `Update verfügbar: ${source}`,
    eyebrow: "Inhalte",
    heading: "Ein Update steht bereit",
    lead: (official, source, version, campaign) =>
      official
        ? `Für die offiziellen Inhalte (${source}) gibt es die neue Version ${version}. Deine Kampagne „${campaign}“ hält noch eine ältere. Du entscheidest pro Eintrag, was du übernimmst; nichts ändert sich von selbst.`
        : `Vom Paket „${source}“ gibt es die neue Version ${version}. Deine Kampagne „${campaign}“ hält noch eine ältere. Du entscheidest pro Eintrag, was du übernimmst; nichts ändert sich von selbst.`,
    note: "Was sich geändert hat",
    labels: { campaign: "Kampagne", source: "Inhalte", version: "Neue Version" },
    action: "Update ansehen",
    signoff: "Viele Grüße aus Questaria",
    why: "Du bekommst diese Nachricht, weil du diese Kampagne leitest.",
    pushTitle: "Update verfügbar",
  },
  en: {
    subject: (source) => `Update available: ${source}`,
    eyebrow: "Content",
    heading: "An update is ready",
    lead: (official, source, version, campaign) =>
      official
        ? `The official content (${source}) has a new version ${version}. Your campaign “${campaign}” still holds an older one. You decide per entry what to take over; nothing changes by itself.`
        : `The package “${source}” has a new version ${version}. Your campaign “${campaign}” still holds an older one. You decide per entry what to take over; nothing changes by itself.`,
    note: "What changed",
    labels: { campaign: "Campaign", source: "Content", version: "New version" },
    action: "View the update",
    signoff: "Best wishes from Questaria",
    why: "You receive this message because you run this campaign.",
    pushTitle: "Update available",
  },
};

export function renderContentUpdateEmail(
  input: ContentUpdateMessageInput & { locale: MessageLocale; siteOrigin: string },
): { subject: string; text: string; html: string } {
  const text = TEXT[input.locale];
  const lead = text.lead(input.official, input.sourceTitle, input.versionLabel, input.campaignName);
  const rendered = renderEmail({
    locale: input.locale,
    siteOrigin: input.siteOrigin,
    preheader: lead,
    eyebrow: text.eyebrow,
    heading: text.heading,
    lead: [lead, ...(input.note ? [`${text.note}: ${input.note}`] : [])],
    details: [
      { label: text.labels.campaign, value: input.campaignName, emphasis: true },
      { label: text.labels.source, value: input.sourceTitle },
      { label: text.labels.version, value: input.versionLabel },
    ],
    action: { label: text.action, url: input.url },
    signoff: text.signoff,
    notes: [text.why],
  });

  return { subject: text.subject(input.sourceTitle), ...rendered };
}

/** Title and text of the push message, in the reader's language. */
export function contentUpdatePush(input: ContentUpdateMessageInput & { locale: MessageLocale }): { title: string; body: string } {
  return { title: TEXT[input.locale].pushTitle, body: `${input.campaignName}: ${input.sourceTitle} ${input.versionLabel}` };
}

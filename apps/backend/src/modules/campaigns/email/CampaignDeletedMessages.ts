import { renderEmail } from "#core/email/layout";
import type { MessageLocale } from "#core/email/locale";

export type CampaignDeletedMessageInput = {
  campaignName: string;
  /** Display name of whoever deleted it; null when unknown. */
  deletedByName: string | null;
  /** `accountDeleted`: deleted with the game master's account. */
  reason?: "accountDeleted" | null;
};

type Names = { campaign: string; by: string | null; accountDeleted: boolean };

/** The texts per language; names arrive unescaped, the layout escapes them. */
const TEXT: Record<
  MessageLocale,
  {
    subject: (names: Names) => string;
    eyebrow: string;
    heading: string;
    lead: (names: Names) => string;
    labels: { campaign: string; by: string };
    action: string;
    signoff: string;
    why: string;
    pushTitle: (names: Names) => string;
    pushBody: (names: Names) => string;
  }
> = {
  de: {
    subject: ({ campaign }) => `Die Kampagne „${campaign}“ wurde gelöscht`,
    eyebrow: "Kampagne gelöscht",
    heading: "Ein Kapitel ist geschlossen",
    lead: ({ campaign, by, accountDeleted }) =>
      accountDeleted
        ? `Die Kampagne „${campaign}“ wurde gelöscht, weil das Konto der Spielleitung gelöscht wurde. Sie ist nicht mehr spielbar.`
        : `${by ?? "Die Spielleitung"} hat die Kampagne „${campaign}“ gelöscht. Sie ist nicht mehr spielbar.`,
    labels: { campaign: "Kampagne", by: "Gelöscht von" },
    action: "Zu deinen Kampagnen",
    signoff: "Auf ein neues Abenteuer.",
    why: "Du bekommst diese E-Mail, weil du Mitglied dieser Kampagne warst. In deinem Konto legst du fest, worüber wir dich per E-Mail informieren.",
    pushTitle: ({ campaign }) => `„${campaign}“ wurde gelöscht`,
    pushBody: ({ by, accountDeleted }) =>
      accountDeleted
        ? "Das Konto der Spielleitung wurde gelöscht. Die Kampagne ist nicht mehr spielbar."
        : by
          ? `${by} hat die Kampagne gelöscht. Sie ist nicht mehr spielbar.`
          : "Die Kampagne ist nicht mehr spielbar.",
  },
  en: {
    subject: ({ campaign }) => `The campaign “${campaign}” was deleted`,
    eyebrow: "Campaign deleted",
    heading: "A chapter has closed",
    lead: ({ campaign, by, accountDeleted }) =>
      accountDeleted
        ? `The campaign “${campaign}” was deleted because the game master's account was deleted. It can no longer be played.`
        : `${by ?? "The game master"} has deleted the campaign “${campaign}”. It can no longer be played.`,
    labels: { campaign: "Campaign", by: "Deleted by" },
    action: "To your campaigns",
    signoff: "Here's to a new adventure.",
    why: "You get this email because you were a member of this campaign. Your account settings decide what we email you about.",
    pushTitle: ({ campaign }) => `“${campaign}” was deleted`,
    pushBody: ({ by, accountDeleted }) =>
      accountDeleted
        ? "The game master's account was deleted. The campaign can no longer be played."
        : by
          ? `${by} deleted the campaign. It can no longer be played.`
          : "The campaign can no longer be played.",
  },
};

const namesOf = (input: CampaignDeletedMessageInput): Names => ({
  campaign: input.campaignName,
  by: input.deletedByName,
  accountDeleted: input.reason === "accountDeleted",
});

/** The mail to a former member in the reader's language. */
export function renderCampaignDeletedEmail(
  input: CampaignDeletedMessageInput & { locale: MessageLocale; siteOrigin: string },
): { subject: string; text: string; html: string } {
  const text = TEXT[input.locale];
  const names = namesOf(input);
  const rendered = renderEmail({
    locale: input.locale,
    siteOrigin: input.siteOrigin,
    preheader: text.lead(names),
    eyebrow: text.eyebrow,
    heading: text.heading,
    lead: [text.lead(names)],
    details: [
      { label: text.labels.campaign, value: input.campaignName, emphasis: true },
      ...(input.deletedByName ? [{ label: text.labels.by, value: input.deletedByName }] : []),
    ],
    action: { label: text.action, url: new URL("/dashboard", input.siteOrigin).toString() },
    signoff: text.signoff,
    notes: [text.why],
  });

  return { subject: text.subject(names), ...rendered };
}

/** Title and text of the push message, in the reader's language. */
export function campaignDeletedPush(
  input: CampaignDeletedMessageInput & { locale: MessageLocale },
): { title: string; body: string } {
  const text = TEXT[input.locale];
  const names = namesOf(input);

  return { title: text.pushTitle(names), body: text.pushBody(names) };
}

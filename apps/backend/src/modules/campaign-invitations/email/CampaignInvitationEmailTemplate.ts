import { renderEmail } from "#core/email/layout";
import {
  formatMessageDateTime,
  type MessageAudience,
  type MessageLocale,
} from "#core/email/locale";
import type { CampaignInvitationRole } from "#src/modules/campaign-invitations/domain/dto/BaseCampaignInvitationDto";

export function buildCampaignInvitationAcceptUrl(input: {
  frontendOrigin: string;
  token: string;
}): string {
  const url = new URL("/invitations/accept", input.frontendOrigin);
  url.hash = `token=${encodeURIComponent(input.token)}`;
  return url.toString();
}

type Names = { campaign: string; inviter: string | null };

/** The invitation's texts per language; names arrive unescaped, the layout escapes them. */
const TEXT: Record<
  MessageLocale,
  {
    /** The role as a value on the certificate. */
    role: Record<CampaignInvitationRole, string>;
    /** The role inside a sentence (push). */
    roleInText: Record<CampaignInvitationRole, string>;
    roleIntro: Record<CampaignInvitationRole, string>;
    subject: (names: Names) => string;
    preheader: (names: Names) => string;
    eyebrow: string;
    heading: string;
    lead: (names: Names) => string;
    labels: { campaign: string; role: string; inviter: string; expires: string };
    action: string;
    signIn: string;
    signoff: string;
    unexpected: string;
    /** Where the address came from and what it is used for (Art. 14 GDPR). */
    reason: string;
    pushTitle: (names: Names) => string;
    pushBody: (names: Names & { role: string }) => string;
  }
> = {
  de: {
    role: { PLAYER: "Spieler", EDITOR: "Editor" },
    roleInText: { PLAYER: "Spieler", EDITOR: "Editor" },
    roleIntro: {
      PLAYER:
        "Als Spieler spielst du deinen Charakter und siehst die Inhalte, die die Spielleitung mit dir teilt.",
      EDITOR:
        "Als Editor bearbeitest du die Inhalte der Kampagne gemeinsam mit der Spielleitung.",
    },
    subject: ({ campaign, inviter }) =>
      inviter ? `${inviter} lädt dich zur Kampagne „${campaign}“ ein` : `Einladung zur Kampagne „${campaign}“`,
    preheader: ({ campaign }) => `Einladung zur Kampagne „${campaign}“ in Questaria.`,
    eyebrow: "Einladung",
    heading: "Einladung zu einer Kampagne",
    lead: ({ campaign, inviter }) =>
      `${inviter ? `${inviter} hat` : "Die Spielleitung hat"} dich in Questaria zur Kampagne „${campaign}“ eingeladen. Über den Knopf unten kannst du die Einladung ansehen und annehmen oder ablehnen.`,
    labels: {
      campaign: "Kampagne",
      role: "Deine Rolle",
      inviter: "Eingeladen von",
      expires: "Gültig bis",
    },
    action: "Einladung ansehen",
    signIn:
      "Melde dich mit dieser E-Mail-Adresse an oder lege ein Konto an – danach kannst du die Einladung annehmen.",
    signoff: "Dein Questaria-Team",
    unexpected:
      "Du hast diese Einladung nicht erwartet? Dann kannst du diese E-Mail einfach ignorieren – ohne deine Zusage passiert nichts.",
    reason:
      "Du erhältst diese E-Mail, weil ein Mitglied von Questaria deine Adresse für diese Einladung angegeben hat. Wir verwenden sie nur für diese Einladung.",
    pushTitle: ({ campaign }) => `Einladung zur Kampagne „${campaign}“`,
    pushBody: ({ inviter, role }) =>
      inviter ? `${inviter} lädt dich als ${role} ein.` : `Du bist als ${role} eingeladen.`,
  },
  en: {
    role: { PLAYER: "Player", EDITOR: "Editor" },
    roleInText: { PLAYER: "player", EDITOR: "editor" },
    roleIntro: {
      PLAYER:
        "As a player you play your character and see the content the game master shares with you.",
      EDITOR:
        "As an editor you work on the campaign's content together with the game master.",
    },
    subject: ({ campaign, inviter }) =>
      inviter ? `${inviter} invites you to the campaign “${campaign}”` : `Invitation to the campaign “${campaign}”`,
    preheader: ({ campaign }) => `Invitation to the campaign “${campaign}” in Questaria.`,
    eyebrow: "Invitation",
    heading: "Invitation to a campaign",
    lead: ({ campaign, inviter }) =>
      `${inviter ?? "The game master"} has invited you to the campaign “${campaign}” in Questaria. Use the button below to view the invitation and accept or decline it.`,
    labels: {
      campaign: "Campaign",
      role: "Your role",
      inviter: "Invited by",
      expires: "Valid until",
    },
    action: "View invitation",
    signIn:
      "Sign in with this email address or create an account – then you can accept the invitation.",
    signoff: "Your Questaria team",
    unexpected:
      "Weren't expecting this invitation? You can simply ignore this email – nothing happens without your answer.",
    reason:
      "You receive this email because a member of Questaria entered your address for this invitation. We use it only for this invitation.",
    pushTitle: ({ campaign }) => `Invitation to the campaign “${campaign}”`,
    pushBody: ({ inviter, role }) =>
      inviter ? `${inviter} invites you as ${role}.` : `You are invited as ${role}.`,
  },
};

type CampaignInvitationMessageInput = {
  campaignName: string;
  /** Display name of the inviting account; null when it is gone. */
  inviterName: string | null;
  role: CampaignInvitationRole;
};

/** The invitation mail in the reader's language, expiry in the reader's time zone. */
export function renderCampaignInvitationEmail(
  input: CampaignInvitationMessageInput & {
    audience: MessageAudience;
    siteOrigin: string;
    expiresAt: Date;
    acceptUrl: string;
  },
): { subject: string; text: string; html: string } {
  const text = TEXT[input.audience.locale];
  const names: Names = { campaign: input.campaignName, inviter: input.inviterName };
  const rendered = renderEmail({
    locale: input.audience.locale,
    siteOrigin: input.siteOrigin,
    preheader: text.preheader(names),
    eyebrow: text.eyebrow,
    heading: text.heading,
    lead: [text.lead(names)],
    details: [
      { label: text.labels.campaign, value: input.campaignName, emphasis: true },
      { label: text.labels.role, value: text.role[input.role] },
      ...(input.inviterName ? [{ label: text.labels.inviter, value: input.inviterName }] : []),
      { label: text.labels.expires, value: formatMessageDateTime(input.expiresAt, input.audience) },
    ],
    detailNote: text.roleIntro[input.role],
    action: { label: text.action, url: input.acceptUrl },
    actionHint: text.signIn,
    signoff: text.signoff,
    notes: [text.unexpected, text.reason],
  });

  return { subject: text.subject(names), ...rendered };
}

/** Title and text of the push message about an invitation, in the reader's language. */
export function campaignInvitationPush(
  input: CampaignInvitationMessageInput & { locale: MessageLocale },
): { title: string; body: string } {
  const text = TEXT[input.locale];
  const names: Names = { campaign: input.campaignName, inviter: input.inviterName };

  return {
    title: text.pushTitle(names),
    body: text.pushBody({ ...names, role: text.roleInText[input.role] }),
  };
}

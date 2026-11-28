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
    pushTitle: (names: Names) => string;
    pushBody: (names: Names & { role: string }) => string;
  }
> = {
  de: {
    role: { PLAYER: "Spieler", EDITOR: "Editor" },
    roleInText: { PLAYER: "Spieler", EDITOR: "Editor" },
    roleIntro: {
      PLAYER:
        "Als Spieler erlebst du die Geschichte mit deinem Charakter, entdeckst, was die Spielleitung nach und nach enthüllt, und schreibst mit jedem Wurf an der Legende mit.",
      EDITOR:
        "Als Editor stehst du der Spielleitung zur Seite: Du baust Orte, Personen und Abenteuer mit auf und hältst die Welt lebendig, bevor die Würfel rollen.",
    },
    subject: ({ campaign, inviter }) =>
      inviter
        ? `${inviter} hält einen Platz am Spieltisch für dich frei`
        : `Ein Platz in „${campaign}“ wartet auf dich`,
    preheader: ({ campaign }) => `Ein Platz in „${campaign}“ wartet auf dich.`,
    eyebrow: "Einladung",
    heading: "Ein neues Abenteuer ruft dich",
    lead: ({ campaign, inviter }) =>
      `${inviter ? `${inviter} hat` : "Die Spielleitung hat"} einen Platz an der Tafel von „${campaign}“ für dich freigehalten. Die Karten sind ausgebreitet, die Würfel liegen bereit – jetzt fehlt nur noch deine Zusage.`,
    labels: {
      campaign: "Kampagne",
      role: "Deine Rolle",
      inviter: "Eingeladen von",
      expires: "Gültig bis",
    },
    action: "Einladung ansehen",
    signIn:
      "Melde dich mit dieser E-Mail-Adresse an oder lege ein Konto an – danach kannst du die Einladung annehmen.",
    signoff: "Wir sehen uns am Spieltisch.",
    unexpected:
      "Du hast diese Einladung nicht erwartet? Dann kannst du diese E-Mail einfach ignorieren – ohne deine Zusage passiert nichts.",
    pushTitle: ({ campaign }) => `Einladung zur Kampagne „${campaign}“`,
    pushBody: ({ inviter, role }) =>
      inviter ? `${inviter} lädt dich als ${role} ein.` : `Du bist als ${role} eingeladen.`,
  },
  en: {
    role: { PLAYER: "Player", EDITOR: "Editor" },
    roleInText: { PLAYER: "player", EDITOR: "editor" },
    roleIntro: {
      PLAYER:
        "As a player you live the story through your character, uncover what the game master reveals bit by bit, and add to the legend with every roll.",
      EDITOR:
        "As an editor you stand by the game master's side: you help build places, people and adventures and keep the world alive before the dice roll.",
    },
    subject: ({ campaign, inviter }) =>
      inviter
        ? `${inviter} has saved you a seat at the table`
        : `A seat in “${campaign}” is waiting for you`,
    preheader: ({ campaign }) => `A seat in “${campaign}” is waiting for you.`,
    eyebrow: "Invitation",
    heading: "A new adventure is calling",
    lead: ({ campaign, inviter }) =>
      `${inviter ?? "The game master"} has saved you a seat at the table of “${campaign}”. The maps are spread out and the dice are ready – all that's missing is your answer.`,
    labels: {
      campaign: "Campaign",
      role: "Your role",
      inviter: "Invited by",
      expires: "Valid until",
    },
    action: "View invitation",
    signIn:
      "Sign in with this email address or create an account – then you can accept the invitation.",
    signoff: "See you at the table.",
    unexpected:
      "Weren't expecting this invitation? You can simply ignore this email – nothing happens without your answer.",
    pushTitle: ({ campaign }) => `Invitation to the campaign “${campaign}”`,
    pushBody: ({ inviter, role }) =>
      inviter ? `${inviter} invites you as ${role}.` : `You are invited as ${role}.`,
  },
};

export type CampaignInvitationMessageInput = {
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
    notes: [text.unexpected],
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

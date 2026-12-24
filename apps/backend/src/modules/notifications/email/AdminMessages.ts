import { renderEmail } from "#core/email/layout";
import { formatMessageDateTime, type MessageAudience, type MessageLocale } from "#core/email/locale";

/** Where letters open in the app. */
const INBOX_PATH = "/konto/postfach";

type Texts = {
  eyebrow: string;
  team: string;
  inbox: string;
  inboxHint: string;
  safety: string;
  why: string;
  pushTitle: string;
  signIn: {
    subject: string;
    heading: string;
    lead: (until: string) => string;
    action: string;
    hint: string;
  };
};

/** Texts per language; the admin's subject and text arrive unescaped, the layout escapes them. */
const TEXT: Record<MessageLocale, Texts> = {
  de: {
    eyebrow: "Nachricht des Questaria-Teams",
    team: "Dein Questaria-Team",
    inbox: "Im Postfach öffnen",
    inboxHint: "Die Nachricht liegt auch in deinem Postfach in Questaria.",
    safety: "Das Questaria-Team fragt dich nie nach deinem Passwort oder nach persönlichen Daten.",
    why: "Du bekommst diese Nachricht, weil du ein Konto bei Questaria hast.",
    pushTitle: "Nachricht vom Questaria-Team",
    signIn: {
      subject: "Dein Anmeldelink für Questaria",
      heading: "Dein Anmeldelink",
      lead: (until) =>
        `Das Questaria-Team hat dir einen Link geschickt, mit dem du dich einmal ohne Passwort anmeldest. Er gilt bis ${until}. Danach kannst du in deinem Konto ein neues Passwort festlegen.`,
      action: "Jetzt anmelden",
      hint: "Hast du keine Hilfe bei der Anmeldung angefragt? Dann ignoriere diese Mail; ohne den Link passiert nichts. Gib den Link an niemanden weiter.",
    },
  },
  en: {
    eyebrow: "Message from the Questaria team",
    team: "Your Questaria team",
    inbox: "Open in your inbox",
    inboxHint: "The message is also in your inbox in Questaria.",
    safety: "The Questaria team never asks for your password or personal data.",
    why: "You receive this message because you have a Questaria account.",
    pushTitle: "Message from the Questaria team",
    signIn: {
      subject: "Your sign-in link for Questaria",
      heading: "Your sign-in link",
      lead: (until) =>
        `The Questaria team sent you a link to sign in once without a password. It is valid until ${until}. Afterwards you can set a new password in your account.`,
      action: "Sign in now",
      hint: "Didn't ask for help signing in? Then ignore this mail; nothing happens without the link. Don't pass the link on to anyone.",
    },
  },
};

/** Paragraphs of a plain text: blank lines separate them, single line breaks stay inside. */
function paragraphsOf(body: string): string[] {
  return body
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function letterUrl(siteOrigin: string, letterId: string): string {
  const url = new URL(INBOX_PATH, siteOrigin);
  url.searchParams.set("brief", letterId);
  return url.toString();
}

/**
 * A message of the Questaria team as mail: the admin's subject and text in the app's look, the
 * reminder that the team never asks for passwords or personal data in the small print. With
 * `letterId` (the letter of the same message) it leads to that letter in the inbox.
 */
export function renderAdminMessageEmail(input: {
  subject: string;
  body: string;
  letterId: string | null;
  locale: MessageLocale;
  siteOrigin: string;
}): { subject: string; text: string; html: string } {
  const text = TEXT[input.locale];
  const paragraphs = paragraphsOf(input.body);
  const rendered = renderEmail({
    locale: input.locale,
    siteOrigin: input.siteOrigin,
    preheader: paragraphs[0] ?? input.subject,
    eyebrow: text.eyebrow,
    heading: input.subject,
    lead: paragraphs,
    ...(input.letterId ? { action: { label: text.inbox, url: letterUrl(input.siteOrigin, input.letterId) }, actionHint: text.inboxHint } : {}),
    signoff: text.team,
    notes: [text.safety, text.why],
  });

  return { subject: input.subject, ...rendered };
}

/** The one-time sign-in link an administrator sends (Clerk sign-in token), valid until `expiresAt`. */
export function renderSignInLinkEmail(input: {
  url: string;
  expiresAt: Date;
  audience: MessageAudience;
  siteOrigin: string;
}): { subject: string; text: string; html: string } {
  const text = TEXT[input.audience.locale];
  const lead = text.signIn.lead(formatMessageDateTime(input.expiresAt, input.audience));
  const rendered = renderEmail({
    locale: input.audience.locale,
    siteOrigin: input.siteOrigin,
    preheader: lead,
    eyebrow: text.eyebrow,
    heading: text.signIn.heading,
    lead: [lead],
    action: { label: text.signIn.action, url: input.url },
    actionHint: text.signIn.hint,
    signoff: text.team,
    notes: [text.safety, text.why],
  });

  return { subject: text.signIn.subject, ...rendered };
}

export function adminMessagePush(input: { subject: string; locale: MessageLocale }): { title: string; body: string } {
  return { title: TEXT[input.locale].pushTitle, body: input.subject };
}

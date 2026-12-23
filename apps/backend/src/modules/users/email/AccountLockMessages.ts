import { renderEmail } from "#core/email/layout";
import { formatMessageDateTime, type MessageAudience, type MessageLocale } from "#core/email/locale";

import type { UserRow } from "#src/modules/users/domain/repository/UsersRepository";

type Lock = Pick<UserRow, "displayName" | "lockedUntil" | "lockReason" | "lockGround" | "lockReported">;
type Mail = { subject: string; text: string; html: string };

/** The legal page a lock rests on (German only). */
const TERMS_PATH = "/nutzungsbedingungen";
const SIGN_IN_PATH = "/login";

type Texts = {
  locked: {
    subject: string;
    eyebrow: string;
    heading: string;
    measure: (until: string | null) => string;
    reason: string;
    ground: Record<NonNullable<Lock["lockGround"]>, (termsUrl: string) => string>;
    reported: Record<"yes" | "no", string>;
    redress: string;
    labels: { account: string; until: string };
    forGood: string;
    action: string;
    why: string;
  };
  unlocked: {
    subject: string;
    eyebrow: string;
    heading: string;
    lead: Record<"expired" | "lifted", string>;
    action: string;
    why: string;
  };
  signoff: string;
};

/** The texts per language; names and reasons arrive unescaped, the layout escapes them. */
const TEXT: Record<MessageLocale, Texts> = {
  de: {
    locked: {
      subject: "Dein Questaria-Konto ist gesperrt",
      eyebrow: "Konto",
      heading: "Dein Konto ist gesperrt",
      measure: (until) =>
        `Wir haben dein Konto bei Questaria ${until ? `bis ${until}` : "dauerhaft"} gesperrt. Solange die Sperre besteht, kannst du dich nicht anmelden, und deine Pakete sind im Marktplatz nicht zu sehen. Deine Inhalte bleiben erhalten.`,
      reason: "Begründung",
      ground: {
        TERMS: (termsUrl) => `Grundlage der Sperre sind unsere Nutzungsbedingungen (${termsUrl}).`,
        LAW: (termsUrl) =>
          `Grundlage der Sperre ist, dass wir Inhalte deines Kontos für rechtswidrig halten; unsere Nutzungsbedingungen (${termsUrl}) verbieten solche Inhalte.`,
      },
      reported: {
        yes: "Anlass war eine Meldung, die uns erreicht hat.",
        no: "Wir sind ohne Meldung selbst darauf aufmerksam geworden.",
      },
      redress:
        "Die Entscheidung hat ein Mensch getroffen, ohne automatisierte Mittel. Bist du nicht einverstanden, kannst du innerhalb von sechs Monaten an info@questaria.de widersprechen; wir prüfen die Entscheidung dann erneut. Der Rechtsweg bleibt dir offen.",
      labels: { account: "Konto", until: "Gesperrt bis" },
      forGood: "dauerhaft",
      action: "Nutzungsbedingungen lesen",
      why: "Du bekommst diese Mail, weil dein Konto bei Questaria gesperrt wurde.",
    },
    unlocked: {
      subject: "Dein Questaria-Konto ist wieder frei",
      eyebrow: "Konto",
      heading: "Dein Konto ist wieder frei",
      lead: {
        expired: "Die Sperre deines Kontos bei Questaria ist abgelaufen. Du kannst dich wieder anmelden; deine Inhalte und Pakete sind wie zuvor da.",
        lifted: "Wir haben die Sperre deines Kontos bei Questaria aufgehoben. Du kannst dich wieder anmelden; deine Inhalte und Pakete sind wie zuvor da.",
      },
      action: "Anmelden",
      why: "Du bekommst diese Mail, weil dein Konto bei Questaria gesperrt war.",
    },
    signoff: "Viele Grüße aus Questaria",
  },
  en: {
    locked: {
      subject: "Your Questaria account is locked",
      eyebrow: "Account",
      heading: "Your account is locked",
      measure: (until) =>
        `We have locked your Questaria account ${until ? `until ${until}` : "permanently"}. While it is locked you cannot sign in, and your packages are not shown in the marketplace. Your content is kept.`,
      reason: "Reason",
      ground: {
        TERMS: (termsUrl) => `The lock rests on our terms of use (${termsUrl}).`,
        LAW: (termsUrl) =>
          `The lock rests on our view that content of your account is unlawful; our terms of use (${termsUrl}) forbid such content.`,
      },
      reported: {
        yes: "It followed a report we received.",
        no: "We noticed it ourselves, without a report.",
      },
      redress:
        "A person made this decision, without automated means. If you disagree, you can object within six months at info@questaria.de; we will then review the decision again. Your right to go to court remains.",
      labels: { account: "Account", until: "Locked until" },
      forGood: "permanently",
      action: "Read the terms of use",
      why: "You receive this mail because your Questaria account was locked.",
    },
    unlocked: {
      subject: "Your Questaria account is free again",
      eyebrow: "Account",
      heading: "Your account is free again",
      lead: {
        expired: "The lock of your Questaria account has run out. You can sign in again; your content and packages are there as before.",
        lifted: "We have lifted the lock of your Questaria account. You can sign in again; your content and packages are there as before.",
      },
      action: "Sign in",
      why: "You receive this mail because your Questaria account was locked.",
    },
    signoff: "Best wishes from Questaria",
  },
};

/**
 * The mail telling an account it is locked, with the statement of reasons Art. 17 DSA asks for:
 * the measure and how long it lasts, the facts, the ground, whether a report led to it, that a
 * person decided, and the ways to object.
 */
export function renderAccountLockedEmail(lock: Lock, audience: MessageAudience, siteOrigin: string): Mail {
  const text = TEXT[audience.locale].locked;
  const until = lock.lockedUntil ? formatMessageDateTime(lock.lockedUntil, audience) : null;
  const termsUrl = `${siteOrigin}${TERMS_PATH}`;
  const measure = text.measure(until);
  const rendered = renderEmail({
    locale: audience.locale,
    siteOrigin,
    preheader: measure,
    eyebrow: text.eyebrow,
    heading: text.heading,
    lead: [
      measure,
      ...(lock.lockReason ? [`${text.reason}: ${lock.lockReason}`] : []),
      text.ground[lock.lockGround ?? "TERMS"](termsUrl),
      text.reported[lock.lockReported ? "yes" : "no"],
      text.redress,
    ],
    details: [
      { label: text.labels.account, value: lock.displayName, emphasis: true },
      { label: text.labels.until, value: until ?? text.forGood },
    ],
    action: { label: text.action, url: termsUrl },
    signoff: TEXT[audience.locale].signoff,
    notes: [text.why],
  });
  return { subject: text.subject, ...rendered };
}

/** The mail telling an account its lock ended, lifted by an administrator or run out. */
export function renderAccountUnlockedEmail(expired: boolean, audience: MessageAudience, siteOrigin: string): Mail {
  const text = TEXT[audience.locale].unlocked;
  const lead = text.lead[expired ? "expired" : "lifted"];
  const rendered = renderEmail({
    locale: audience.locale,
    siteOrigin,
    preheader: lead,
    eyebrow: text.eyebrow,
    heading: text.heading,
    lead: [lead],
    action: { label: text.action, url: `${siteOrigin}${SIGN_IN_PATH}` },
    signoff: TEXT[audience.locale].signoff,
    notes: [text.why],
  });
  return { subject: text.subject, ...rendered };
}

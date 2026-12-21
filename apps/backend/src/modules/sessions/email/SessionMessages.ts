import { renderEmail } from "#core/email/layout";
import {
  formatMessageDateTime,
  formatMessageTimeRange,
  type MessageAudience,
  type MessageLocale,
} from "#core/email/locale";

/** Which news a message brings. */
export type SessionNews = "invited" | "rescheduled" | "cancelled" | "reminder" | "answerReminder";

export type SessionMessageInput = {
  news: SessionNews;
  campaignName: string;
  sessionName: string;
  number: number;
  startsAt: Date;
  endsAt: Date | null;
  mode: "ONLINE" | "IN_PERSON";
  place: string | null;
  replyBy: Date | null;
  /** Display name of the game master who sent it; null when unknown. */
  senderName: string | null;
  /** The invitation's own text (plain), only with an invitation. */
  message: string | null;
  /** What changed (`startsAt`, `endsAt`, `mode`, `place`), only with a rescheduling. */
  fields: readonly string[];
  /** The participants are asked to answer again. */
  responsesReset: boolean;
  /** Where the session opens in the app. */
  url: string;
};

type Texts = {
  subject: Record<SessionNews, (session: string, campaign: string) => string>;
  eyebrow: Record<SessionNews, string>;
  heading: Record<SessionNews, string>;
  lead: Record<SessionNews, (input: { by: string; session: string; campaign: string }) => string>;
  changed: (what: string) => string;
  fields: { time: string; place: string };
  answerAgain: string;
  labels: { campaign: string; session: string; when: string; where: string; replyBy: string };
  online: string;
  inPerson: string;
  action: Record<SessionNews, string>;
  signoff: string;
  why: string;
  gameMaster: string;
  and: string;
  pushTitle: Record<SessionNews, (session: string) => string>;
  pushBody: Record<SessionNews, (when: string, campaign: string) => string>;
};

/** The texts per language; names arrive unescaped, the layout escapes them. */
const TEXT: Record<MessageLocale, Texts> = {
  de: {
    subject: {
      invited: (session, campaign) => `Einladung: ${session} · ${campaign}`,
      rescheduled: (session, campaign) => `Geändert: ${session} · ${campaign}`,
      cancelled: (session, campaign) => `Abgesagt: ${session} · ${campaign}`,
      reminder: (session, campaign) => `Erinnerung: ${session} · ${campaign}`,
      answerReminder: (session, campaign) => `Bist du dabei? ${session} · ${campaign}`,
    },
    eyebrow: {
      invited: "Einladung",
      rescheduled: "Geändert",
      cancelled: "Abgesagt",
      reminder: "Erinnerung",
      answerReminder: "Antwort fehlt",
    },
    heading: {
      invited: "Der nächste Spielabend steht an",
      rescheduled: "Der Spielabend wurde verschoben",
      cancelled: "Der Spielabend fällt aus",
      reminder: "Bald geht es los",
      answerReminder: "Deine Antwort fehlt noch",
    },
    lead: {
      invited: ({ by, session, campaign }) => `${by} lädt dich zu ${session} der Kampagne „${campaign}“ ein.`,
      rescheduled: ({ by, session, campaign }) => `${by} hat ${session} der Kampagne „${campaign}“ geändert.`,
      cancelled: ({ by, session, campaign }) => `${by} hat ${session} der Kampagne „${campaign}“ abgesagt.`,
      reminder: ({ session, campaign }) => `Du hast für ${session} der Kampagne „${campaign}“ zugesagt. Hier noch einmal alles Wichtige.`,
      answerReminder: ({ session, campaign }) =>
        `Du hast auf die Einladung zu ${session} der Kampagne „${campaign}“ noch nicht geantwortet. Gib der Spielleitung bitte Bescheid.`,
    },
    changed: (what) => `Geändert: ${what}.`,
    fields: { time: "Termin", place: "Ort" },
    answerAgain: "Bitte gib noch einmal Bescheid, ob du dabei bist.",
    labels: { campaign: "Kampagne", session: "Session", when: "Wann", where: "Wo", replyBy: "Antwort bis" },
    online: "Online",
    inPerson: "Vor Ort",
    action: {
      invited: "Zusagen oder absagen",
      rescheduled: "Session ansehen",
      cancelled: "Zur Kampagne",
      reminder: "Session ansehen",
      answerReminder: "Zusagen oder absagen",
    },
    signoff: "Bis bald am Spieltisch.",
    why: "Du bekommst diese E-Mail, weil du zu dieser Session eingeladen bist. In deinem Konto legst du fest, worüber wir dich per E-Mail informieren.",
    gameMaster: "Die Spielleitung",
    and: "und",
    pushTitle: {
      invited: (session) => `Einladung: ${session}`,
      rescheduled: (session) => `Geändert: ${session}`,
      cancelled: (session) => `Abgesagt: ${session}`,
      reminder: (session) => `Erinnerung: ${session}`,
      answerReminder: (session) => `Bist du dabei? ${session}`,
    },
    pushBody: {
      invited: (when, campaign) => `${when} · ${campaign}. Bist du dabei?`,
      rescheduled: (when, campaign) => `Jetzt ${when} · ${campaign}`,
      cancelled: (when, campaign) => `Der Termin ${when} · ${campaign} entfällt.`,
      reminder: (when, campaign) => `${when} · ${campaign}`,
      answerReminder: (when, campaign) => `${when} · ${campaign}. Deine Antwort fehlt noch.`,
    },
  },
  en: {
    subject: {
      invited: (session, campaign) => `Invitation: ${session} · ${campaign}`,
      rescheduled: (session, campaign) => `Changed: ${session} · ${campaign}`,
      cancelled: (session, campaign) => `Called off: ${session} · ${campaign}`,
      reminder: (session, campaign) => `Reminder: ${session} · ${campaign}`,
      answerReminder: (session, campaign) => `Are you in? ${session} · ${campaign}`,
    },
    eyebrow: {
      invited: "Invitation",
      rescheduled: "Changed",
      cancelled: "Called off",
      reminder: "Reminder",
      answerReminder: "Answer missing",
    },
    heading: {
      invited: "The next game night is coming up",
      rescheduled: "The game night has moved",
      cancelled: "The game night is called off",
      reminder: "It starts soon",
      answerReminder: "Your answer is still missing",
    },
    lead: {
      invited: ({ by, session, campaign }) => `${by} invites you to ${session} of the campaign “${campaign}”.`,
      rescheduled: ({ by, session, campaign }) => `${by} changed ${session} of the campaign “${campaign}”.`,
      cancelled: ({ by, session, campaign }) => `${by} called off ${session} of the campaign “${campaign}”.`,
      reminder: ({ session, campaign }) => `You said yes to ${session} of the campaign “${campaign}”. Here is everything once more.`,
      answerReminder: ({ session, campaign }) =>
        `You haven't answered the invitation to ${session} of the campaign “${campaign}” yet. Please let the game master know.`,
    },
    changed: (what) => `Changed: ${what}.`,
    fields: { time: "date and time", place: "place" },
    answerAgain: "Please let us know again whether you can make it.",
    labels: { campaign: "Campaign", session: "Session", when: "When", where: "Where", replyBy: "Answer by" },
    online: "Online",
    inPerson: "In person",
    action: {
      invited: "Accept or decline",
      rescheduled: "View the session",
      cancelled: "To the campaign",
      reminder: "View the session",
      answerReminder: "Accept or decline",
    },
    signoff: "See you at the table.",
    why: "You get this email because you are invited to this session. Your account settings decide what we email you about.",
    gameMaster: "The game master",
    and: "and",
    pushTitle: {
      invited: (session) => `Invitation: ${session}`,
      rescheduled: (session) => `Changed: ${session}`,
      cancelled: (session) => `Called off: ${session}`,
      reminder: (session) => `Reminder: ${session}`,
      answerReminder: (session) => `Are you in? ${session}`,
    },
    pushBody: {
      invited: (when, campaign) => `${when} · ${campaign}. Are you in?`,
      rescheduled: (when, campaign) => `Now ${when} · ${campaign}`,
      cancelled: (when, campaign) => `${when} · ${campaign} won't take place.`,
      reminder: (when, campaign) => `${when} · ${campaign}`,
      answerReminder: (when, campaign) => `${when} · ${campaign}. Your answer is still missing.`,
    },
  },
};

/** "Session 9 „Name“", with the quotes of the language. */
function labelOf(input: SessionMessageInput, locale: MessageLocale): string {
  return locale === "de" ? `Session ${input.number} „${input.sessionName}“` : `Session ${input.number} “${input.sessionName}”`;
}

/** Start, and the end where there is one, in the reader's language and time zone. */
function whenOf(input: SessionMessageInput, audience: MessageAudience): string {
  return input.endsAt
    ? formatMessageTimeRange(input.startsAt, input.endsAt, audience)
    : formatMessageDateTime(input.startsAt, audience);
}

function whereOf(input: SessionMessageInput, text: Texts): string {
  const mode = input.mode === "ONLINE" ? text.online : text.inPerson;

  return input.place ? `${mode} · ${input.place}` : mode;
}

function changedOf(input: SessionMessageInput, text: Texts): string | null {
  const parts = [
    ...(input.fields.some((field) => field === "startsAt" || field === "endsAt") ? [text.fields.time] : []),
    ...(input.fields.some((field) => field === "mode" || field === "place") ? [text.fields.place] : []),
  ];

  return parts.length > 0 ? text.changed(parts.join(` ${text.and} `)) : null;
}

/** The mail to a participant in their language and time zone. */
export function renderSessionEmail(
  input: SessionMessageInput & { audience: MessageAudience; siteOrigin: string },
): { subject: string; text: string; html: string } {
  const text = TEXT[input.audience.locale];
  const session = labelOf(input, input.audience.locale);
  const lead = text.lead[input.news]({ by: input.senderName ?? text.gameMaster, session, campaign: input.campaignName });
  const changed = input.news === "rescheduled" ? changedOf(input, text) : null;
  const paragraphs = [
    lead,
    ...(changed ? [changed] : []),
    ...(input.news === "invited" && input.message ? [input.message] : []),
    ...(input.news === "rescheduled" && input.responsesReset ? [text.answerAgain] : []),
  ];
  const rendered = renderEmail({
    locale: input.audience.locale,
    siteOrigin: input.siteOrigin,
    preheader: lead,
    eyebrow: text.eyebrow[input.news],
    heading: text.heading[input.news],
    lead: paragraphs,
    details: [
      { label: text.labels.session, value: `${input.number} · ${input.sessionName}`, emphasis: true },
      { label: text.labels.campaign, value: input.campaignName },
      { label: text.labels.when, value: whenOf(input, input.audience) },
      { label: text.labels.where, value: whereOf(input, text) },
      ...(input.replyBy && input.news !== "cancelled"
        ? [{ label: text.labels.replyBy, value: formatMessageDateTime(input.replyBy, input.audience) }]
        : []),
    ],
    action: { label: text.action[input.news], url: input.url },
    signoff: text.signoff,
    notes: [text.why],
  });

  return { subject: text.subject[input.news](session, input.campaignName), ...rendered };
}

/** Title and text of the push message, in the reader's language and time zone. */
export function sessionPush(input: SessionMessageInput & { audience: MessageAudience }): { title: string; body: string } {
  const text = TEXT[input.audience.locale];

  return {
    title: text.pushTitle[input.news](labelOf(input, input.audience.locale)),
    body: text.pushBody[input.news](formatMessageDateTime(input.startsAt, input.audience), input.campaignName),
  };
}

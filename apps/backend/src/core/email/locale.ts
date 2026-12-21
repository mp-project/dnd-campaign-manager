import { warnFallback } from "#core/log/warnFallback";

/**
 * Languages the app writes mails and push messages in; German is the reference and the fallback.
 * Keep in step with the frontend's languages (`@dnd/i18n`).
 */
const MESSAGE_LOCALES = ["de", "en"] as const;

export type MessageLocale = (typeof MESSAGE_LOCALES)[number];

/** Who reads a mail or push message: their language and time zone (from the account's settings). */
export type MessageAudience = { locale: MessageLocale; timeZone: string };

/** German in Europe/Berlin, for a reader nothing is known about. */
export const DEFAULT_MESSAGE_AUDIENCE: MessageAudience = { locale: "de", timeZone: "Europe/Berlin" };

/** The language of an account setting (`de`, `en-GB` …); anything unknown is German. */
export function messageLocaleOf(locale: string | null | undefined): MessageLocale {
  const language = locale?.slice(0, 2).toLowerCase();
  return MESSAGE_LOCALES.find((candidate) => candidate === language) ?? "de";
}

/** The audience of an account's settings. */
export function messageAudienceOf(settings: {
  locale: string | null | undefined;
  timezone: string | null | undefined;
}): MessageAudience {
  return {
    locale: messageLocaleOf(settings.locale),
    timeZone: settings.timezone || DEFAULT_MESSAGE_AUDIENCE.timeZone,
  };
}

const DATE_TIME_LOCALE: Record<MessageLocale, string> = { de: "de-DE", en: "en-GB" };

/**
 * Date and time in the reader's language and time zone, with the zone named ("5. Dezember 2026,
 * 15:32 Uhr (MEZ)", "5 December 2026, 15:32 CET"). An unknown time zone falls back to the default
 * one, so a mail never fails over it.
 */
export function formatMessageDateTime(value: Date, audience: MessageAudience): string {
  try {
    return formatIn(value, audience.locale, audience.timeZone);
  } catch (error) {
    // An account time zone the runtime doesn't know (settings are checked, so only after a change
    // of the runtime's zone data): the default zone, said explicitly by the zone name.
    warnFallback(error, "Unknown time zone in a message, default zone used", {
      timeZone: audience.timeZone,
    });
    return formatIn(value, audience.locale, DEFAULT_MESSAGE_AUDIENCE.timeZone);
  }
}

/**
 * A span of time like `formatMessageDateTime`; on one day the end names only its time ("5. Dezember
 * 2026, 19:00 – 23:00 Uhr (MEZ)"), else both ends are written out.
 */
export function formatMessageTimeRange(start: Date, end: Date, audience: MessageAudience): string {
  try {
    return rangeIn(start, end, audience.locale, audience.timeZone);
  } catch (error) {
    // Like `formatMessageDateTime`: an unknown zone falls back to the default one.
    warnFallback(error, "Unknown time zone in a message, default zone used", {
      timeZone: audience.timeZone,
    });
    return rangeIn(start, end, audience.locale, DEFAULT_MESSAGE_AUDIENCE.timeZone);
  }
}

function rangeIn(start: Date, end: Date, locale: MessageLocale, timeZone: string): string {
  const tag = DATE_TIME_LOCALE[locale];
  const day = new Intl.DateTimeFormat(tag, { dateStyle: "long", timeZone });

  if (day.format(start) !== day.format(end)) {
    return `${formatIn(start, locale, timeZone)} – ${formatIn(end, locale, timeZone)}`;
  }

  const time = new Intl.DateTimeFormat(tag, { timeStyle: "short", timeZone });
  const zone = new Intl.DateTimeFormat(tag, { timeZone, timeZoneName: "short" })
    .formatToParts(start)
    .find((part) => part.type === "timeZoneName")?.value;
  const span = `${day.format(start)}, ${time.format(start)} – ${time.format(end)}`;

  if (locale === "de") {
    return zone ? `${span} Uhr (${zone})` : `${span} Uhr`;
  }

  return zone ? `${span} ${zone}` : span;
}

function formatIn(value: Date, locale: MessageLocale, timeZone: string): string {
  const tag = DATE_TIME_LOCALE[locale];
  const date = new Intl.DateTimeFormat(tag, { dateStyle: "long", timeZone }).format(value);
  const time = new Intl.DateTimeFormat(tag, { timeStyle: "short", timeZone }).format(value);
  const zone = new Intl.DateTimeFormat(tag, { timeZone, timeZoneName: "short" })
    .formatToParts(value)
    .find((part) => part.type === "timeZoneName")?.value;

  if (locale === "de") {
    return zone ? `${date}, ${time} Uhr (${zone})` : `${date}, ${time} Uhr`;
  }

  return zone ? `${date}, ${time} ${zone}` : `${date}, ${time}`;
}

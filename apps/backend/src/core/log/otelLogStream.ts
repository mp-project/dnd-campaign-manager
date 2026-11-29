import { logs, SeverityNumber, type Attributes, type Logger } from "@opentelemetry/api";
import type { DestinationStream } from "pino";

// Loads every definition, so the categories below are complete whatever was imported first.
import "#core/log/catalog/index";
import { logEventCatalog } from "#core/log/events/index";
import { lineMessage, lineTime, type PinoLine } from "#core/log/exportLine";

const SEVERITY_BY_PINO_LEVEL: Record<number, [SeverityNumber, string]> = {
  10: [SeverityNumber.TRACE, "TRACE"],
  20: [SeverityNumber.DEBUG, "DEBUG"],
  30: [SeverityNumber.INFO, "INFO"],
  40: [SeverityNumber.WARN, "WARN"],
  50: [SeverityNumber.ERROR, "ERROR"],
  60: [SeverityNumber.FATAL, "FATAL"],
};

/** Context fields of plain lines (not events), copied as they are. */
const PLAIN_FIELDS = ["requestId", "userId", "campaignId", "task"] as const;

function isAttributeValue(value: unknown): value is string | number | boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

let categories: ReadonlyMap<string, { category: string; subject: string }> | undefined;

/** Category and subject key by event type, from the catalog (read once, after all are defined). */
function catalogEntry(type: string) {
  categories ??= new Map(logEventCatalog().map((entry) => [entry.type, entry]));
  return categories.get(type);
}

/**
 * The attributes Grafana filters by (Loki structured metadata), so the common queries work
 * without parsing the line: the event's type, category and outcome, the subject's type and id,
 * who acted, the campaign and request, and `retention` (security events are kept 120 days, the
 * rest 90). Category and subject come from the catalog; the line itself stays short.
 */
function attributesOf(parsed: PinoLine): Attributes {
  const attributes: Attributes = {};
  const type = typeof parsed.event === "string" ? parsed.event : undefined;

  if (!type) {
    for (const field of PLAIN_FIELDS) {
      if (isAttributeValue(parsed[field])) attributes[field] = parsed[field];
    }

    attributes.retention = "standard";
    return attributes;
  }

  const entry = catalogEntry(type);
  const actor = parsed.actor;
  const subjectKey = Object.keys(parsed).find(
    (key) => !["level", "time", "event", "actor", "eventId"].includes(key),
  );
  const subject = subjectKey ? (parsed[subjectKey] as Record<string, unknown> | undefined) : undefined;

  attributes.event_type = type;
  attributes.event_category = entry?.category ?? "unknown";
  attributes.event_outcome = isAttributeValue(parsed.outcome) ? parsed.outcome : "success";
  if (isAttributeValue(parsed.eventId)) attributes.event_id = parsed.eventId;
  if (subjectKey) attributes.subject_type = subjectKey;
  if (subject && typeof subject === "object" && isAttributeValue(subject.id)) attributes.subject_id = subject.id;
  if (typeof actor === "string") attributes.actor_type = actor;
  if (actor && typeof actor === "object") {
    const { id, role } = actor as { id?: unknown; role?: unknown };
    attributes.actor_type = "user";
    if (isAttributeValue(id)) attributes.actor_id = id;
    if (isAttributeValue(role)) attributes.actor_role = role;
  }
  if (isAttributeValue(parsed.campaign)) attributes.campaign_id = parsed.campaign;
  if (isAttributeValue(parsed.request)) attributes.request_id = parsed.request;
  if (isAttributeValue(parsed.cause)) attributes.cause_id = parsed.cause;
  attributes.retention = parsed.security === true ? "security" : "standard";

  return attributes;
}

/** The OpenTelemetry log record for one pino line; exported for tests. */
export function toOtelLogRecord(line: string) {
  const parsed = JSON.parse(line) as PinoLine;
  const [severityNumber, severityText] =
    SEVERITY_BY_PINO_LEVEL[typeof parsed.level === "number" ? parsed.level : 30] ??
    SEVERITY_BY_PINO_LEVEL[30]!;

  return {
    timestamp: lineTime(parsed),
    severityNumber,
    severityText,
    // The line as written to stdout (already redacted): `| json` in Loki reads every field.
    body: line.trimEnd(),
    attributes: { ...attributesOf(parsed), msg: lineMessage(parsed) },
  };
}

/**
 * A pino destination that hands every line to the OpenTelemetry SDK, which batches and exports
 * them (Grafana Loki). pino writes synchronously inside the log call, so the record picks up the
 * active span and carries `trace_id`/`span_id` without extra fields.
 */
export function createOtelLogStream(logger: Logger = logs.getLogger("questaria")): DestinationStream {
  return {
    write(line: string) {
      logger.emit(toOtelLogRecord(line));
    },
  };
}

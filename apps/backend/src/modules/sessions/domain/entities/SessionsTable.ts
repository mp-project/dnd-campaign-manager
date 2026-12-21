import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";

/**
 * Where a session stands: planned by the game master without telling anybody, invited (the
 * participants were told and answer), running at the game table, called off, or played (closed with who
 * came and what happened).
 */
export const SESSION_STATES = ["DRAFT", "INVITED", "RUNNING", "CANCELLED", "PLAYED"] as const;

/** Whether the group meets online or at a place. */
export const SESSION_MODES = ["ONLINE", "IN_PERSON"] as const;

/** What an invited member answered; no row means no answer yet. */
export const SESSION_RESPONSES = ["YES", "MAYBE", "NO"] as const;

/**
 * Reminders the worker sends by itself: to those who said yes a day before the start (`START`), and
 * to those who haven't answered a day before the answers are due (`ANSWER`).
 */
const SESSION_REMINDER_KINDS = ["START", "ANSWER"] as const;

/** Upper bounds; the DTOs use the same values. */
export const SESSION_PLACE_MAX_LENGTH = 200;
export const SESSION_ANNOUNCEMENT_MAX_LENGTH = 10_000;
export const SESSION_AGENDA_MAX_LENGTH = 20_000;
export const SESSION_MESSAGE_MAX_LENGTH = 2_000;
export const SESSION_PREPARED_MAX = 30;
export const SESSION_PARTICIPANTS_MAX = 50;
export const SESSION_RECAP_MAX_LENGTH = 2_000;
export const SESSION_PROTOCOL_MAX_LENGTH = 50_000;
/** A played session lasted at most a day. */
export const SESSION_PLAYED_MINUTES_MAX = 1_440;

export const sessionStateEnum = pgEnum("session_state", SESSION_STATES);
export const sessionReminderKindEnum = pgEnum("session_reminder_kind", SESSION_REMINDER_KINDS);
export const sessionModeEnum = pgEnum("session_mode", SESSION_MODES);
export const sessionResponseEnum = pgEnum("session_response", SESSION_RESPONSES);

/**
 * A game session of a campaign, the content of an asset of type `SESSION` (name and summary belong to
 * the asset). Numbered per campaign in the order they were planned. The participants it names read
 * it once they are invited (agenda, start and prepared content stay with game master and editors).
 * Start scene and prepared content name assets without a reference, so they stay archivable.
 * At most one session of a campaign runs, which the unique index tells by its times: an index can't
 * use an enum value added in the same migration.
 */
export const sessions = pgTable(
  "sessions",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    /** "Session 9": the next number of the campaign when it was planned, never handed out twice. */
    number: integer("number").notNull(),
    state: sessionStateEnum("state").notNull().default("DRAFT"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    /** When it is meant to end; null: open end. */
    endsAt: timestamp("ends_at", { withTimezone: true }),
    mode: sessionModeEnum("mode").notNull().default("ONLINE"),
    /** Where: an address, or for online sessions the channel or link; plain text. */
    place: text("place"),
    /** Markdown for the participants, without spoilers. */
    announcement: text("announcement").notNull().default(""),
    /** Markdown, only for game master and editors: what is meant to happen. */
    agenda: text("agenda").notNull().default(""),
    /** The scene of a storyline the session starts at; game master and editors only. */
    startSectionAssetId: uuid("start_section_asset_id"),
    /** Content of the campaign prepared for the session; game master and editors only. */
    preparedAssetIds: uuid("prepared_asset_ids").array().notNull().default(sql`'{}'::uuid[]`),
    /** Accounts invited to the session (members of the campaign). */
    participantIds: uuid("participant_ids").array().notNull().default(sql`'{}'::uuid[]`),
    /** Until when the participants are asked to answer; null: no date. */
    replyBy: timestamp("reply_by", { withTimezone: true }),
    /** Plain text of the invitation, shown in the letter and the mail. */
    invitationMessage: text("invitation_message"),
    invitedAt: timestamp("invited_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** When it was started at the game table; null: never, so its planned times count. */
    startedAt: timestamp("started_at", { withTimezone: true }),
    /** When the session was closed as played. */
    playedAt: timestamp("played_at", { withTimezone: true }),
    /** How long the group played; null: not noted. */
    playedMinutes: integer("played_minutes"),
    /** Accounts that were at the table (members when it was closed). */
    attendeeIds: uuid("attendee_ids").array().notNull().default(sql`'{}'::uuid[]`),
    /** Markdown: what happened, in a few sentences. */
    recap: text("recap").notNull().default(""),
    /** Markdown: the protocol of the evening. */
    protocol: text("protocol").notNull().default(""),
    /** Whether the participants read recap, protocol and who came (else game master and editors only). */
    protocolShared: boolean("protocol_shared").notNull().default(false),
  },
  (table) => [
    foreignKey({
      name: "sessions_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("sessions_asset_active_unique_idx", [table.assetId], table.deletedAt),
    uniqueActiveIndex("sessions_campaign_number_unique_idx", [table.campaignId, table.number], table.deletedAt),
    uniqueIndex("sessions_campaign_running_unique_idx")
      .on(table.campaignId)
      .where(sql`${table.startedAt} is not null and ${table.playedAt} is null and ${table.deletedAt} is null`),
    index("sessions_campaign_starts_idx").on(table.campaignId, table.startsAt),
    index("sessions_participants_idx").using("gin", table.participantIds),
    check("sessions_number_check", sql`${table.number} >= 1`),
    check("sessions_ends_check", sql`${table.endsAt} is null or ${table.endsAt} > ${table.startsAt}`),
    check("sessions_reply_by_check", sql`${table.replyBy} is null or ${table.replyBy} <= ${table.startsAt}`),
    check(
      "sessions_place_length_check",
      sql`${table.place} is null or char_length(${table.place}) between 1 and ${sql.raw(String(SESSION_PLACE_MAX_LENGTH))}`,
    ),
    check(
      "sessions_announcement_length_check",
      sql`char_length(${table.announcement}) <= ${sql.raw(String(SESSION_ANNOUNCEMENT_MAX_LENGTH))}`,
    ),
    check(
      "sessions_agenda_length_check",
      sql`char_length(${table.agenda}) <= ${sql.raw(String(SESSION_AGENDA_MAX_LENGTH))}`,
    ),
    check(
      "sessions_message_length_check",
      sql`${table.invitationMessage} is null or char_length(${table.invitationMessage}) between 1 and ${sql.raw(String(SESSION_MESSAGE_MAX_LENGTH))}`,
    ),
    check(
      "sessions_state_dates_check",
      sql`(${table.state} = 'CANCELLED') = (${table.cancelledAt} is not null) and (${table.state}::text = 'PLAYED') = (${table.playedAt} is not null) and (${table.state} <> 'DRAFT' or ${table.invitedAt} is null) and (${table.state} <> 'INVITED' or ${table.invitedAt} is not null)`,
    ),
    check(
      "sessions_running_check",
      sql`(${table.state}::text = 'RUNNING') = (${table.startedAt} is not null and ${table.playedAt} is null)`,
    ),
    check(
      "sessions_played_minutes_check",
      sql`${table.playedMinutes} is null or ${table.playedMinutes} between 1 and ${sql.raw(String(SESSION_PLAYED_MINUTES_MAX))}`,
    ),
    check("sessions_recap_length_check", sql`char_length(${table.recap}) <= ${sql.raw(String(SESSION_RECAP_MAX_LENGTH))}`),
    check(
      "sessions_protocol_length_check",
      sql`char_length(${table.protocol}) <= ${sql.raw(String(SESSION_PROTOCOL_MAX_LENGTH))}`,
    ),
  ],
);

/**
 * The answers of the participants. They are no content (each participant answers for themselves, the
 * game master can't), so they have no history: answering writes the row, a reset or leaving the
 * session deletes it. A participant without a row hasn't answered.
 */
export const sessionResponses = pgTable(
  "session_responses",
  {
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    response: sessionResponseEnum("response").notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: "session_responses_pk", columns: [table.sessionId, table.userId] }),
    index("session_responses_campaign_idx").on(table.campaignId),
  ],
);

/**
 * Which automatic reminders went out, one row per session, kind and the time it reminded of (the
 * start or the answer date). Moving the session gives a new time, so it reminds again; the row is
 * claimed in the transaction that records the reminder's event, so no reminder goes out twice.
 */
export const sessionReminders = pgTable(
  "session_reminders",
  {
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    kind: sessionReminderKindEnum("kind").notNull(),
    dueFor: timestamp("due_for", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: "session_reminders_pk", columns: [table.sessionId, table.kind, table.dueFor] }),
    index("session_reminders_campaign_idx").on(table.campaignId),
  ],
);

export type SessionRow = typeof sessions.$inferSelect;
export type SessionResponseRow = typeof sessionResponses.$inferSelect;
export type SessionResponse = (typeof SESSION_RESPONSES)[number];
export type SessionReminderKind = (typeof SESSION_REMINDER_KINDS)[number];

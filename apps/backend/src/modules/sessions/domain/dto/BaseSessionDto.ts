import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import {
  SESSION_AGENDA_MAX_LENGTH,
  SESSION_ANNOUNCEMENT_MAX_LENGTH,
  SESSION_MESSAGE_MAX_LENGTH,
  SESSION_MODES,
  SESSION_PARTICIPANTS_MAX,
  SESSION_PLACE_MAX_LENGTH,
  SESSION_PLAYED_MINUTES_MAX,
  SESSION_PROTOCOL_MAX_LENGTH,
  SESSION_RECAP_MAX_LENGTH,
  SESSION_PREPARED_MAX,
  SESSION_RESPONSES,
  SESSION_STATES,
} from "#src/modules/sessions/domain/entities/SessionsTable";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

const uniqueIds = (max: number) =>
  z
    .array(uuidDto)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, { message: "Each id only once" });

/**
 * All session fields with their validation rules, including the asset fields a session shows as its
 * own (`name` is the title of the asset). Request and response DTOs derive their fields from this
 * schema via `pick`.
 */
export const SessionBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  number: z.number().int().min(1),
  /** Where the session stands; `status` is about the content (archived or not). */
  state: z.enum(SESSION_STATES),
  startsAt: isoDateTimeDto,
  /** Null: open end. */
  endsAt: isoDateTimeDto.nullable(),
  mode: z.enum(SESSION_MODES),
  /** An address, or the channel or link of an online session; plain text, never rendered. */
  place: optionalText(SESSION_PLACE_MAX_LENGTH),
  /** Markdown for the participants; only the rendered `announcementHtml` of a response is HTML. */
  announcement: z.string().max(SESSION_ANNOUNCEMENT_MAX_LENGTH),
  /** Markdown for game master and editors. */
  agenda: z.string().max(SESSION_AGENDA_MAX_LENGTH),
  /** A scene (`STORYLINE_SECTION`) of the campaign the session starts at. */
  startSectionAssetId: uuidDto.nullable(),
  /** Content of the campaign prepared for the session. */
  preparedAssetIds: uniqueIds(SESSION_PREPARED_MAX),
  /** Members of the campaign invited to the session. */
  participantIds: uniqueIds(SESSION_PARTICIPANTS_MAX),
  /** Until when the participants are asked to answer; not after the start. */
  replyBy: isoDateTimeDto.nullable(),
  /** Plain text sent with the invitation. */
  invitationMessage: optionalText(SESSION_MESSAGE_MAX_LENGTH),
  invitedAt: isoDateTimeDto.nullable(),
  cancelledAt: isoDateTimeDto.nullable(),
  /** When it was started at the game table; null: not yet, or it was played without. */
  startedAt: isoDateTimeDto.nullable(),
  playedAt: isoDateTimeDto.nullable(),
  /** How long the group played, in minutes; null: not noted. */
  playedMinutes: z.number().int().min(1).max(SESSION_PLAYED_MINUTES_MAX).nullable(),
  /** Accounts that were at the table. */
  attendeeIds: uniqueIds(SESSION_PARTICIPANTS_MAX),
  /** Markdown: what happened, in a few sentences. */
  recap: z.string().max(SESSION_RECAP_MAX_LENGTH),
  /** Markdown: the protocol of the evening. */
  protocol: z.string().max(SESSION_PROTOCOL_MAX_LENGTH),
  /** Whether the participants read recap, protocol and who came. */
  protocolShared: z.boolean(),
  response: z.enum(SESSION_RESPONSES),
});

/** The rules between times, for create and update alike (the stored state is checked again). */
export function timesProblem(times: {
  startsAt: string | Date;
  endsAt: string | Date | null;
  replyBy: string | Date | null;
}): { path: string; message: string } | null {
  const starts = new Date(times.startsAt).getTime();

  if (times.endsAt !== null && new Date(times.endsAt).getTime() <= starts) {
    return { path: "endsAt", message: "The session ends after it starts" };
  }
  if (times.replyBy !== null && new Date(times.replyBy).getTime() > starts) {
    return { path: "replyBy", message: "Answers are due before the session starts" };
  }
  return null;
}

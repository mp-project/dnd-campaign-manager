import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { SessionBaseSchema } from "#src/modules/sessions/domain/dto/BaseSessionDto";
import type {
  SessionResponseRow,
  SessionWithAsset,
} from "#src/modules/sessions/domain/repository/SessionsRepository";

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/** Content a session names (start scene, prepared content), by its asset, type and current name. */
const SessionRefSchema = z.strictObject({
  assetId: uuidDto,
  assetType: z.string(),
  name: SessionBaseSchema.shape.name,
});

/** One participant's answer; participants without one haven't answered. */
const SessionAnswerSchema = z.strictObject({
  userId: uuidDto,
  response: SessionBaseSchema.shape.response,
  respondedAt: isoDateTimeDto,
});

/** What a list shows of a played session: duration, who came, the recap. */
const SessionPlayedSummarySchema = z.strictObject({
  minutes: SessionBaseSchema.shape.playedMinutes,
  attendeeIds: z.array(uuidDto),
  recapHtml: htmlDto,
});

/** A played session as its view shows it, with the protocol. */
const SessionPlayedSchema = SessionPlayedSummarySchema.extend({ protocolHtml: htmlDto });

/** What the whole group sees of a session, game master and participants alike. */
const SessionCommonSchema = SessionBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  number: true,
  state: true,
  startsAt: true,
  endsAt: true,
  mode: true,
  place: true,
  participantIds: true,
  replyBy: true,
  invitedAt: true,
  startedAt: true,
  cancelledAt: true,
  playedAt: true,
}).extend({
  updatedAt: isoDateTimeDto,
  answers: z.array(SessionAnswerSchema),
  /** The reader's own answer; null when they haven't answered or aren't invited. */
  ownResponse: SessionBaseSchema.shape.response.nullable(),
});

/**
 * View for game master, editors and administrators. `version` and the audit fields belong to the
 * session, `assetVersion` to its asset; changes send both back.
 */
export const ResponseSessionFullSchema = baseEntityResponseDto
  .extend(SessionCommonSchema.shape)
  .extend(
    SessionBaseSchema.pick({
      campaignId: true,
      status: true,
      announcement: true,
      agenda: true,
      startSectionAssetId: true,
      invitationMessage: true,
      playedMinutes: true,
      attendeeIds: true,
      recap: true,
      protocol: true,
      protocolShared: true,
    }).shape,
  )
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    announcementHtml: htmlDto,
    agendaHtml: htmlDto,
    // Stored lists are checked when written; responses don't refuse them again.
    preparedAssetIds: z.array(uuidDto),
    /** Start scene and prepared content by current name; what is gone is left out. */
    references: z.array(SessionRefSchema),
    /** Once played: duration, who came, recap and protocol rendered. */
    played: SessionPlayedSchema.nullable(),
  });

export const ResponseUpdateSessionSchema = ResponseSessionFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * View for invited players. Strict, so nothing else can leave the server: no agenda, start scene,
 * prepared content or audit data.
 */
const ResponseSessionPlayerSchema = SessionCommonSchema.extend(
  SessionBaseSchema.pick({ invitationMessage: true }).shape,
).extend({
  view: z.literal("PLAYER"),
  announcementHtml: htmlDto,
  /** Only once played and the game master shared it. */
  played: SessionPlayedSchema.nullable(),
});

export const ResponseSessionSchema = z.discriminatedUnion("view", [ResponseSessionFullSchema, ResponseSessionPlayerSchema]);

/** List entry for game master and editors: enough to show and act (texts come with the detail). */
const ResponseSessionListItemFullSchema = ResponseSessionFullSchema.pick({
  view: true,
  id: true,
  version: true,
  assetVersion: true,
  status: true,
  startSectionAssetId: true,
  preparedAssetIds: true,
  references: true,
  protocolShared: true,
})
  .extend(SessionCommonSchema.shape)
  .extend({ played: SessionPlayedSummarySchema.nullable() });

const ResponseSessionListItemPlayerSchema = ResponseSessionPlayerSchema.pick({ view: true })
  .extend(SessionCommonSchema.shape)
  .extend({ played: SessionPlayedSummarySchema.nullable() });

/** Every session the viewer reads in one answer, newest start first. */
export const ResponseSessionListSchema = z.strictObject({
  data: z.array(
    z.discriminatedUnion("view", [ResponseSessionListItemFullSchema, ResponseSessionListItemPlayerSchema]),
  ),
});

/** The participant's own answer after answering. */
export const ResponseSessionAnswerSchema = SessionAnswerSchema;

export type ResponseSessionFullDto = z.infer<typeof ResponseSessionFullSchema>;
type ResponseSessionPlayerDto = z.infer<typeof ResponseSessionPlayerSchema>;
export type ResponseSessionDto = z.infer<typeof ResponseSessionSchema>;
export type ResponseSessionListDto = z.infer<typeof ResponseSessionListSchema>;
export type ResponseSessionAnswerDto = z.infer<typeof ResponseSessionAnswerSchema>;
export type SessionRefDto = z.infer<typeof SessionRefSchema>;

/** What a view needs besides the row: the answers and, for the full view, the named content. */
export type SessionExtras = {
  answers: readonly SessionResponseRow[];
  viewerId: string | null;
  references: SessionRefDto[];
};

const iso = (value: Date | null) => value?.toISOString() ?? null;

type SessionRowOnly = SessionWithAsset["session"];

/** Duration, who came and the recap of a played session; for players only once it is shared. */
function playedSummaryOf(session: SessionRowOnly, full: boolean) {
  if (session.state !== "PLAYED" || (!full && !session.protocolShared)) return null;

  return {
    minutes: session.playedMinutes,
    attendeeIds: session.attendeeIds,
    recapHtml: renderSafeMarkdown("MARKDOWN", session.recap),
  };
}

function playedOf(session: SessionRowOnly, full: boolean) {
  const summary = playedSummaryOf(session, full);

  return summary ? { ...summary, protocolHtml: renderSafeMarkdown("MARKDOWN", session.protocol) } : null;
}

export function toSessionAnswer(row: SessionResponseRow): ResponseSessionAnswerDto {
  return { userId: row.userId, response: row.response, respondedAt: row.respondedAt.toISOString() };
}

function common({ session, asset }: SessionWithAsset, extras: SessionExtras) {
  // Answers of accounts that are no longer invited are deleted with the change; filtered anyway.
  const invited = new Set(session.participantIds);
  const answers = extras.answers.filter((row) => row.sessionId === session.id && invited.has(row.userId));

  return {
    id: session.id,
    assetId: session.assetId,
    name: asset.title,
    summary: asset.summary,
    number: session.number,
    state: session.state,
    startsAt: session.startsAt.toISOString(),
    endsAt: iso(session.endsAt),
    mode: session.mode,
    place: session.place,
    participantIds: session.participantIds,
    replyBy: iso(session.replyBy),
    invitedAt: iso(session.invitedAt),
    startedAt: iso(session.startedAt),
    cancelledAt: iso(session.cancelledAt),
    playedAt: iso(session.playedAt),
    updatedAt: session.updatedAt.toISOString(),
    answers: answers.map(toSessionAnswer),
    ownResponse: answers.find((row) => row.userId === extras.viewerId)?.response ?? null,
  };
}

export function toSessionFullResponse(row: SessionWithAsset, extras: SessionExtras): ResponseSessionFullDto {
  const { session, asset } = row;

  return {
    ...common(row, extras),
    view: "FULL",
    version: session.version,
    createdAt: session.createdAt.toISOString(),
    deletedAt: iso(session.deletedAt),
    createdBy: session.createdBy,
    updatedBy: session.updatedBy,
    assetVersion: asset.version,
    campaignId: session.campaignId,
    status: asset.status,
    announcement: session.announcement,
    announcementHtml: renderSafeMarkdown("MARKDOWN", session.announcement),
    agenda: session.agenda,
    agendaHtml: renderSafeMarkdown("MARKDOWN", session.agenda),
    startSectionAssetId: session.startSectionAssetId,
    preparedAssetIds: session.preparedAssetIds,
    invitationMessage: session.invitationMessage,
    playedMinutes: session.playedMinutes,
    attendeeIds: session.attendeeIds,
    recap: session.recap,
    protocol: session.protocol,
    protocolShared: session.protocolShared,
    references: extras.references,
    played: playedOf(session, true),
  };
}

export function toSessionPlayerResponse(row: SessionWithAsset, extras: SessionExtras): ResponseSessionPlayerDto {
  return {
    ...common(row, extras),
    view: "PLAYER",
    announcementHtml: renderSafeMarkdown("MARKDOWN", row.session.announcement),
    invitationMessage: row.session.invitationMessage,
    played: playedOf(row.session, false),
  };
}

export function toSessionListItemFull(row: SessionWithAsset, extras: SessionExtras): ResponseSessionListDto["data"][number] {
  return {
    ...common(row, extras),
    view: "FULL",
    version: row.session.version,
    assetVersion: row.asset.version,
    status: row.asset.status,
    startSectionAssetId: row.session.startSectionAssetId,
    preparedAssetIds: row.session.preparedAssetIds,
    references: extras.references,
    protocolShared: row.session.protocolShared,
    played: playedSummaryOf(row.session, true),
  };
}

export function toSessionListItemPlayer(row: SessionWithAsset, extras: SessionExtras): ResponseSessionListDto["data"][number] {
  return { ...common(row, extras), view: "PLAYER", played: playedSummaryOf(row.session, false) };
}

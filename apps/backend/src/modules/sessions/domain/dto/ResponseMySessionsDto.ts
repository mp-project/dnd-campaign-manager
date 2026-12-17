import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { SessionBaseSchema } from "#src/modules/sessions/domain/dto/BaseSessionDto";

const SessionCampaignSchema = z.strictObject({ id: uuidDto, slug: z.string(), name: z.string() });

/** A planned or invited session of one of the viewer's campaigns that hasn't ended yet. */
const UpcomingSessionSchema = z.strictObject({
  campaign: SessionCampaignSchema,
  id: uuidDto,
  assetId: uuidDto,
  name: z.string(),
  number: SessionBaseSchema.shape.number,
  /** `DRAFT` only for game master and editors, who plan it. */
  state: z.enum(["DRAFT", "INVITED"]),
  startsAt: isoDateTimeDto,
  endsAt: isoDateTimeDto.nullable(),
  mode: SessionBaseSchema.shape.mode,
  place: z.string().nullable(),
  replyBy: isoDateTimeDto.nullable(),
  /** Game master or editor of the campaign: plans the session rather than answering it. */
  manages: z.boolean(),
  /** Invited to it: may answer (`ownResponse`). */
  isParticipant: z.boolean(),
  ownResponse: SessionBaseSchema.shape.response.nullable(),
  /** Answers of the participants so far, and how many haven't answered. */
  answers: z.strictObject({
    yes: z.number().int().min(0),
    maybe: z.number().int().min(0),
    no: z.number().int().min(0),
    open: z.number().int().min(0),
  }),
});

/** Per campaign of the viewer: when it is played next and when it was played last (sessions the viewer reads). */
const CampaignSessionsSchema = z.strictObject({
  campaignId: uuidDto,
  nextStartsAt: isoDateTimeDto.nullable(),
  lastPlayedAt: isoDateTimeDto.nullable(),
});

export const ResponseMySessionsSchema = z.strictObject({
  /** Soonest first, at most 20. */
  upcoming: z.array(UpcomingSessionSchema),
  campaigns: z.array(CampaignSessionsSchema),
});

export type ResponseMySessionsDto = z.infer<typeof ResponseMySessionsSchema>;
export type UpcomingSessionDto = z.infer<typeof UpcomingSessionSchema>;

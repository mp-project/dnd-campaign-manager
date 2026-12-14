import { z } from "zod";

import { SessionBaseSchema, timesProblem } from "#src/modules/sessions/domain/dto/BaseSessionDto";

/**
 * Asset and session are created in one action, always as a draft with the campaign's next number;
 * nobody hears of it until it is invited (`POST …/invite`). The asset is always active: whether the
 * session is planned, invited or called off is its `state`.
 */
export const CreateSessionSchema = SessionBaseSchema.pick({ name: true, startsAt: true })
  .extend({
    summary: SessionBaseSchema.shape.summary.optional(),
    endsAt: SessionBaseSchema.shape.endsAt.default(null),
    mode: SessionBaseSchema.shape.mode.default("ONLINE"),
    place: SessionBaseSchema.shape.place.default(null),
    announcement: SessionBaseSchema.shape.announcement.default(""),
    agenda: SessionBaseSchema.shape.agenda.default(""),
    startSectionAssetId: SessionBaseSchema.shape.startSectionAssetId.default(null),
    preparedAssetIds: SessionBaseSchema.shape.preparedAssetIds.default([]),
    participantIds: SessionBaseSchema.shape.participantIds.default([]),
    replyBy: SessionBaseSchema.shape.replyBy.default(null),
    invitationMessage: SessionBaseSchema.shape.invitationMessage.default(null),
  })
  .superRefine((value, ctx) => {
    const problem = timesProblem(value);

    if (problem) ctx.addIssue({ code: "custom", path: [problem.path], message: problem.message });
  });

export type CreateSessionDto = z.infer<typeof CreateSessionSchema>;

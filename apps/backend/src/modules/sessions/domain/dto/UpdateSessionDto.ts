import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { SessionBaseSchema } from "#src/modules/sessions/domain/dto/BaseSessionDto";

/** `expectedAssetVersion` is the version of the asset, which holds name and summary. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * What happens to the participants when date, time or place of an invited session change:
 * `inform` sends everybody a letter about it (and push or mail as they chose), `resetResponses`
 * asks them to answer again. Without it nobody is told and the answers stay.
 */
const RescheduleNoticeSchema = z.strictObject({
  inform: z.boolean(),
  resetResponses: z.boolean(),
});

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). State changes through its own routes; a called-off session isn't changed any more.
 * Participants added to an invited session are invited at once. Duration, attendees, recap,
 * protocol and its sharing change only once the session is played (409 `notPlayed`).
 */
export const UpdateSessionSchema = SessionBaseSchema.pick({
  name: true,
  summary: true,
  startsAt: true,
  endsAt: true,
  mode: true,
  place: true,
  announcement: true,
  agenda: true,
  startSectionAssetId: true,
  preparedAssetIds: true,
  participantIds: true,
  replyBy: true,
  invitationMessage: true,
  playedMinutes: true,
  attendeeIds: true,
  recap: true,
  protocol: true,
  protocolShared: true,
})
  .partial()
  .extend({ notice: RescheduleNoticeSchema.optional() })
  .extend(expectedVersionDto.shape)
  .extend(expectedAssetVersionDto.shape)
  .refine(
    (value) =>
      Object.entries(value).some(
        ([key, fieldValue]) =>
          key !== "expectedVersion" && key !== "expectedAssetVersion" && key !== "notice" && fieldValue !== undefined,
      ),
    { message: "At least one field must be provided for patch updates" },
  );

/** Archiving and restoring change the asset, so both use the asset version. */
export const SessionLifecycleCommandSchema = expectedAssetVersionDto;

/**
 * Sends the invitation of a draft: every participant gets a letter (and push or mail as they chose)
 * and may answer from then on. `invitationMessage` replaces the stored one when sent.
 */
export const InviteSessionSchema = expectedVersionDto.extend({
  invitationMessage: SessionBaseSchema.shape.invitationMessage.optional(),
});

/** Calls the session off; the participants of an invited one are told. */
export const CancelSessionSchema = expectedVersionDto;

/** The participant's own answer. */
export const RespondSessionSchema = z.strictObject({
  response: SessionBaseSchema.shape.response,
});

export type UpdateSessionDto = z.infer<typeof UpdateSessionSchema>;
export type InviteSessionDto = z.infer<typeof InviteSessionSchema>;
export type CancelSessionDto = z.infer<typeof CancelSessionSchema>;
export type RespondSessionDto = z.infer<typeof RespondSessionSchema>;

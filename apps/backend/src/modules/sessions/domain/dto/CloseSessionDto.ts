import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { SessionBaseSchema } from "#src/modules/sessions/domain/dto/BaseSessionDto";

/**
 * Closes a session that took place: how long, who was there (members of the campaign), what
 * happened (recap and protocol, Markdown with mentions) and whether the participants read it. The
 * experience of the evening goes through the characters' award, not here.
 */
export const CloseSessionSchema = expectedVersionDto.extend({
  playedMinutes: SessionBaseSchema.shape.playedMinutes.default(null),
  attendeeIds: SessionBaseSchema.shape.attendeeIds,
  recap: SessionBaseSchema.shape.recap.default(""),
  protocol: SessionBaseSchema.shape.protocol.default(""),
  protocolShared: SessionBaseSchema.shape.protocolShared.default(false),
});

export type CloseSessionDto = z.infer<typeof CloseSessionSchema>;

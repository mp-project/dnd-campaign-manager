import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { notificationKinds } from "#src/modules/notifications/domain/entities/NotificationsTable";

/**
 * All fields of a letter. The text is `messageKey` with `params`, translated by the reader's
 * client; `subjectId` names what the letter is about (for `CAMPAIGN_INVITATION` the invitation).
 */
export const NotificationBaseSchema = z.strictObject({
  id: uuidDto,
  kind: z.enum(notificationKinds),
  campaignId: uuidDto.nullable(),
  messageKey: z.string().min(1),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  subjectId: uuidDto.nullable(),
  createdAt: isoDateTimeDto,
  readAt: isoDateTimeDto.nullable(),
  archivedAt: isoDateTimeDto.nullable(),
});

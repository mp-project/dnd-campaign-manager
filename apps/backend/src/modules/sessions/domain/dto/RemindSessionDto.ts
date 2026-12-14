import { z } from "zod";

/** Whom the game master's reminder went to: the participants without an answer then. */
export const ResponseSessionReminderSchema = z.object({
  userIds: z.array(z.uuid()),
});

export type ResponseSessionReminderDto = z.infer<typeof ResponseSessionReminderSchema>;

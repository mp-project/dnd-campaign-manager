import { z } from "zod";

/** Links the browser's Beams device to the signed-in account ("Authenticated Users"). */
export const ResponsePushTokenSchema = z.strictObject({
  token: z.string().min(1),
});

export type ResponsePushTokenDto = z.infer<typeof ResponsePushTokenSchema>;

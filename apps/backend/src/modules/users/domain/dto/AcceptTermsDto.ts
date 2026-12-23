import { z } from "zod";

/** Agreement to the terms of use: the version the account read (409 `termsOutdated` unless it is the current one). */
export const AcceptTermsSchema = z.strictObject({
  version: z.string().min(1).max(32),
});

export type AcceptTermsDto = z.infer<typeof AcceptTermsSchema>;

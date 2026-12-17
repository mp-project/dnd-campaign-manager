import { z } from "zod";

/**
 * The account's library: the container of its own content outside any campaign. Content routes
 * take `id` as their campaign id; `rulesetId` is only the default ruleset of new rule content.
 */
export const ResponseLibrarySchema = z.strictObject({
  id: z.uuid(),
  slug: z.string(),
  rulesetId: z.uuid(),
});

/** `library` null while the account has none (it is set up on first use). */
export const ResponseOwnLibrarySchema = z.strictObject({
  library: ResponseLibrarySchema.nullable(),
});

export type ResponseLibraryDto = z.infer<typeof ResponseLibrarySchema>;
export type ResponseOwnLibraryDto = z.infer<typeof ResponseOwnLibrarySchema>;

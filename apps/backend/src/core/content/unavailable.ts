import { z } from "zod";

/**
 * Why a referenced asset is not available to the viewer, naming only what they may know:
 * `ARCHIVED` (archived and no longer in use), `NOT_RELEASED` (rule content of the campaign whose
 * release to players was withdrawn or never given), `UNAVAILABLE` (deleted, hidden or never
 * readable; never told apart). `LOCKED` (subscription) comes with the first feature package.
 */
const UNAVAILABLE_REASONS = ["ARCHIVED", "NOT_RELEASED", "UNAVAILABLE"] as const;

export type UnavailableReason = (typeof UNAVAILABLE_REASONS)[number];

/**
 * A reference the viewer can't follow (any longer). It doesn't vanish: the client shows a warning
 * at the field, so a game master sees what to replace.
 */
export const UnavailableReferenceSchema = z.strictObject({
  id: z.uuid(),
  available: z.literal(false),
  reason: z.enum(UNAVAILABLE_REASONS),
});

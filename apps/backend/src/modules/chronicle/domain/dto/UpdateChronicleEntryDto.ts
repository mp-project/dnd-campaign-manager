import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { ChronicleEntryBaseSchema } from "#src/modules/chronicle/domain/dto/BaseChronicleEntryDto";

/**
 * The sent fields change, at `expectedVersion` (412 otherwise). A recorded entry changes only its
 * session, who reads it and its thread (409 `recorded` for the others). `resolved` closes or reopens
 * an open thread.
 */
export const UpdateChronicleEntrySchema = ChronicleEntryBaseSchema.pick({
  text: true,
  kind: true,
  occurredAt: true,
  sessionId: true,
  subjectAssetId: true,
  visibility: true,
  visibleTo: true,
  openThread: true,
})
  .extend({ resolved: z.boolean() })
  .partial()
  .extend(expectedVersionDto.shape)
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one field must be provided for patch updates",
  });

/** Deleting names the version it saw (query). */
export const DeleteChronicleEntrySchema = expectedVersionDto;

export type UpdateChronicleEntryDto = z.infer<typeof UpdateChronicleEntrySchema>;

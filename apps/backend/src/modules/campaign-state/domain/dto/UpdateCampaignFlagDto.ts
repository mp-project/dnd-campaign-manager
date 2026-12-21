import type { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { CampaignFlagBaseSchema } from "#src/modules/campaign-state/domain/dto/BaseCampaignFlagDto";

/**
 * The sent fields change; `expectedVersion` must be the flag's current version (412 otherwise),
 * because setting a flag is a decision about the game, not a text merged with others.
 */
export const UpdateCampaignFlagSchema = CampaignFlagBaseSchema.pick({ name: true, description: true, isSet: true })
  .partial()
  .extend(expectedVersionDto.shape)
  .refine(
    (value) => value.name !== undefined || value.description !== undefined || value.isSet !== undefined,
    { message: "At least one field must be provided for patch updates" },
  );

/** Deleting names the version it saw (query). */
export const DeleteCampaignFlagSchema = expectedVersionDto;

export type UpdateCampaignFlagDto = z.infer<typeof UpdateCampaignFlagSchema>;

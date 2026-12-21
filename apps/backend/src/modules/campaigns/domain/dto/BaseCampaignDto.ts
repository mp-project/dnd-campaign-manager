import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { campaignKindEnum, campaignStatusEnum } from "#src/modules/campaigns/domain/entities/CampaignsTable";

/**
 * All campaign fields with their validation rules.
 * Request and response DTOs derive their fields from this schema.
 */
export const CampaignBaseSchema = baseEntityResponseDto.extend({
  ownerUserId: uuidDto,
  rulesetId: uuidDto,
  /** `WORKBENCH`: an official workbench of a ruleset; `OFFICIAL`: an official campaign (both administrators only); `LIBRARY`: an account's library; else `CAMPAIGN`. */
  kind: z.enum(campaignKindEnum.enumValues),
  name: z.string().trim().min(1).max(160),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().min(1).max(4000).nullable(),
  status: z.enum(campaignStatusEnum.enumValues),
  /** Set while archived (out of the lists, read-only until restored). */
  archivedAt: isoDateTimeDto.nullable(),
  currentGameDay: z.number().int().nonnegative(),
  longRestCount: z.number().int().nonnegative(),
});

/** Why the campaign time changed; stored as the reason of the history entry. */
export const campaignTimeReasonDto = z.string().trim().min(1).max(4000);

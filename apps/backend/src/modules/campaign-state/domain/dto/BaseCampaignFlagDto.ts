import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import {
  CAMPAIGN_FLAG_DESCRIPTION_MAX_LENGTH,
  CAMPAIGN_FLAG_NAME_MAX_LENGTH,
} from "#src/modules/campaign-state/domain/entities/CampaignFlagsTable";

/**
 * All fields of a story flag with their validation rules. Request and response DTOs derive from it
 * via `pick`.
 */
export const CampaignFlagBaseSchema = z.strictObject({
  id: uuidDto,
  campaignId: uuidDto,
  /** Unique in the campaign regardless of case. */
  name: z.string().trim().min(1).max(CAMPAIGN_FLAG_NAME_MAX_LENGTH),
  /** Raw text, never rendered as HTML. */
  description: z.string().trim().min(1).max(CAMPAIGN_FLAG_DESCRIPTION_MAX_LENGTH).nullable(),
  isSet: z.boolean(),
  /** When it became set; null while it isn't. */
  setAt: isoDateTimeDto.nullable(),
});

import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ResponseMediaLinkSchema } from "#src/modules/media/domain/dto/MediaLinkDto";

export const RequestCampaignPictureParamsSchema = z.strictObject({ campaignId: uuidDto });

/** One of the campaign's image files, or null for none. */
export const SetCampaignPictureSchema = z.strictObject({ mediaId: uuidDto.nullable() });

/**
 * The campaign's picture: `mediaId` the chosen file (game master and editors, also before its
 * variant is ready), `link` its display variant once ready (every member).
 */
export const ResponseCampaignPictureSchema = z.strictObject({
  mediaId: uuidDto.nullable(),
  link: ResponseMediaLinkSchema.nullable(),
});

/** The pictures of the viewer's active campaigns that are ready to show. */
export const ResponseMyCampaignPicturesSchema = z.strictObject({
  data: z.array(z.strictObject({ campaignId: uuidDto, link: ResponseMediaLinkSchema })),
});

export type SetCampaignPictureDto = z.infer<typeof SetCampaignPictureSchema>;
export type ResponseCampaignPictureDto = z.infer<typeof ResponseCampaignPictureSchema>;
export type ResponseMyCampaignPicturesDto = z.infer<typeof ResponseMyCampaignPicturesSchema>;

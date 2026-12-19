import { z } from "zod";

import { expectedVersionDto, paginationDto, uuidDto } from "#core/http/dto";
import {
  AssetMediaBaseSchema,
  MediaFileBaseSchema,
  MediaUploadBaseSchema,
} from "#src/modules/media/domain/dto/BaseMediaDto";

export const RequestMediaParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestMediaItemParamsSchema = RequestMediaParamsSchema.extend({
  mediaId: uuidDto,
});

export const RequestAssetMediaParamsSchema = RequestMediaParamsSchema.extend({
  assetId: uuidDto,
});

/** `languages=all`: the files of every language with their own texts, for editing; else those of the language shown. */
export const RequestAssetMediaQuerySchema = z.strictObject({ languages: z.literal("all").optional() });

export const RequestAssetMediaItemParamsSchema = RequestAssetMediaParamsSchema.extend({
  assignmentId: uuidDto,
});

export const RequestMediaUploadParamsSchema = RequestMediaParamsSchema.extend({
  uploadId: uuidDto,
});

export const RequestMediaUploadPartParamsSchema = RequestMediaUploadParamsSchema.extend({
  partNumber: z.coerce.number().int().positive().max(10_000),
});

/** `kind` narrows the list to one kind of file (`audio` for the audio library). */
export const RequestMediaQuerySchema = paginationDto.extend({
  kind: z.enum(["image", "audio"]).optional(),
});

export const mediaVariantDto = z.enum(["thumbnail", "display"]);

/** Without `variant` the original; a variant not ready yet also delivers the original. */
export const RequestMediaContentQuerySchema = z.strictObject({
  variant: mediaVariantDto.optional(),
});

export const CreateMediaUploadSchema = MediaUploadBaseSchema.pick({
  originalName: true,
  mimeType: true,
  sizeBytes: true,
}).extend({
  title: MediaFileBaseSchema.shape.title.unwrap().optional(),
  altText: MediaFileBaseSchema.shape.altText.unwrap().optional(),
  /** Playing time the browser read from an audio or video file; refused for other files. */
  durationSeconds: MediaFileBaseSchema.shape.durationSeconds.unwrap().optional(),
  /** The content the file is for; players upload only for content they write themselves (their characters). */
  assetId: uuidDto.optional(),
}).refine(
  (value) =>
    value.durationSeconds === undefined ||
    value.mimeType.startsWith("audio/") ||
    value.mimeType.startsWith("video/"),
  { path: ["durationSeconds"], message: "Only audio and video files have a playing time" },
);

export const AttachMediaSchema = AssetMediaBaseSchema.pick({
  mediaId: true,
  role: true,
}).extend({
  title: AssetMediaBaseSchema.shape.title.optional(),
  caption: AssetMediaBaseSchema.shape.caption.optional(),
  altText: AssetMediaBaseSchema.shape.altText.optional(),
  language: AssetMediaBaseSchema.shape.language.default(null),
  translations: AssetMediaBaseSchema.shape.translations.default({}),
  crop: AssetMediaBaseSchema.shape.crop.default(null),
  visibility: AssetMediaBaseSchema.shape.visibility.default("GM_ONLY"),
  isPrimary: AssetMediaBaseSchema.shape.isPrimary.default(false),
  displayOrder: AssetMediaBaseSchema.shape.displayOrder.default(0),
});

/** The file cannot change: that is a different assignment, so detach and attach instead. */
export const UpdateAssetMediaSchema = AssetMediaBaseSchema.pick({
  role: true,
  title: true,
  caption: true,
  altText: true,
  translations: true,
  crop: true,
  visibility: true,
  isPrimary: true,
  displayOrder: true,
})
  .partial()
  .extend(expectedVersionDto.shape)
  .refine(
    (value) =>
      Object.entries(value).some(
        ([key, fieldValue]) => key !== "expectedVersion" && fieldValue !== undefined,
      ),
    {
      message: "At least one field must be provided for patch updates",
    },
  );

export type RequestMediaQueryDto = z.infer<typeof RequestMediaQuerySchema>;
export type RequestMediaContentQueryDto = z.infer<typeof RequestMediaContentQuerySchema>;
export type CreateMediaUploadDto = z.infer<typeof CreateMediaUploadSchema>;
export type AttachMediaDto = z.infer<typeof AttachMediaSchema>;
export type UpdateAssetMediaDto = z.infer<typeof UpdateAssetMediaSchema>;

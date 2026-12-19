import { z } from "zod";

import { ContentLanguageSchema } from "#core/content/language";
import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import {
  ASSET_MEDIA_ROLES,
  ASSET_MEDIA_VISIBILITIES,
  MEDIA_DURATION_SECONDS_MAX,
  MEDIA_SCOPES,
  MEDIA_STATUSES,
  MEDIA_UPLOAD_STATUSES,
} from "#src/modules/media/domain/entities/MediaTable";

/**
 * All fields of a file with their validation rules. The storage key is left out on purpose: it
 * never leaves the server.
 */
export const MediaFileBaseSchema = z.strictObject({
  id: uuidDto,
  campaignId: uuidDto.nullable(),
  scope: z.enum(MEDIA_SCOPES),
  originalName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().nonnegative(),
  sha256: z.string().length(64),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  /** Playing time of audio and video as the uploading browser read it; null for other files. */
  durationSeconds: z.number().int().min(0).max(MEDIA_DURATION_SECONDS_MAX).nullable(),
  status: z.enum(MEDIA_STATUSES),
  uploadedBy: uuidDto,
  title: z.string().trim().min(1).max(160).nullable(),
  altText: z.string().trim().min(1).max(500).nullable(),
});

/** A running upload; the handle of the storage and the key stay on the server. */
export const MediaUploadBaseSchema = MediaFileBaseSchema.pick({
  id: true,
  originalName: true,
  mimeType: true,
  title: true,
  altText: true,
}).extend({
  sizeBytes: z.number().int().positive(),
  partSizeBytes: z.number().int().positive(),
  partCount: z.number().int().positive(),
  status: z.enum(MEDIA_UPLOAD_STATUSES),
  expiresAt: isoDateTimeDto,
  uploadedParts: z.array(z.number().int().positive()),
});

/** The least share of the width a crop keeps; smaller ones would only show pixels. */
const CROP_MIN_WIDTH = 0.05;
/** Rounding of the client. */
const CROP_TOLERANCE = 1e-6;

/** The square part of a picture to show; that it ends within the height is up to the client, which knows the proportions. */
export const PictureCropSchema = z
  .strictObject({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().min(CROP_MIN_WIDTH).max(1),
  })
  .refine((crop) => crop.x + crop.width <= 1 + CROP_TOLERANCE, { path: ["width"], message: "The crop must lie within the picture" });

/** All fields of an assignment; request and response DTOs derive from it via `pick`. */
const AssetMediaTranslationsSchema = z.partialRecord(
  ContentLanguageSchema,
  z.strictObject({
    title: z.string().trim().min(1).max(200).optional(),
    caption: z.string().trim().min(1).max(5000).optional(),
    altText: z.string().trim().min(1).max(500).optional(),
  }),
);

export const AssetMediaBaseSchema = z.strictObject({
  id: uuidDto,
  campaignId: uuidDto,
  assetId: uuidDto,
  mediaId: uuidDto,
  role: z.enum(ASSET_MEDIA_ROLES),
  title: MediaFileBaseSchema.shape.title,
  caption: z.string().trim().min(1).max(5000).nullable(),
  altText: MediaFileBaseSchema.shape.altText,
  /** Shown only in this language, in place of the role's shared files; `null` for every language. */
  language: ContentLanguageSchema.nullable(),
  /** Its texts in other languages, for a file every language shares. */
  translations: AssetMediaTranslationsSchema,
  /** The part of the picture to show; `null` for all of it. */
  crop: PictureCropSchema.nullable(),
  visibility: z.enum(ASSET_MEDIA_VISIBILITIES),
  isPrimary: z.boolean(),
  displayOrder: z.number().int().min(0).max(1_000_000),
});

import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import { AMBIENCE_FIELD_MAX, soundsFieldDto } from "#src/modules/audio/index";
import {
  LOCATION_ACCESS_CONDITION_MAX_LENGTH,
  LOCATION_ACCESSIBILITIES,
  LOCATION_CONDITIONS,
  LOCATION_CONNECTION_KINDS,
  LOCATION_DANGERS,
  LOCATION_DESCRIPTION_MAX_LENGTH,
  LOCATION_EPITHET_MAX_LENGTH,
  LOCATION_GM_NOTES_MAX_LENGTH,
  LOCATION_SECRET_MAX_LENGTH,
  LOCATION_TRAVEL_MODES,
  LOCATION_TYPES,
} from "#src/modules/locations/domain/entities/LocationsTable";

/** Longest journey a connection names: a year, in minutes. */
const MAX_TRAVEL_MINUTES = 525_600;

/** One way from a place to another of the campaign; `key` stays when the way is changed. */
export const LocationConnectionSchema = z.strictObject({
  key: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  /** The other place (its id, not its asset id). */
  targetId: uuidDto,
  kind: z.enum(LOCATION_CONNECTION_KINDS),
  travelMinutes: z.number().int().min(1).max(MAX_TRAVEL_MINUTES).nullable(),
  travelMode: z.enum(LOCATION_TRAVEL_MODES).nullable(),
  danger: z.enum(LOCATION_DANGERS).nullable(),
  /** Usable both ways; otherwise only from this place to the other. */
  bidirectional: z.boolean(),
  note: z.string().trim().min(1).max(500).nullable(),
});

const LocationConnectionsSchema = z
  .array(LocationConnectionSchema)
  .max(50)
  .refine((items) => new Set(items.map((item) => item.key)).size === items.length, {
    message: "Connection keys must be unique",
  })
  .refine((items) => new Set(items.map((item) => item.targetId)).size === items.length, {
    message: "One connection per place",
  });

/**
 * All location fields with their validation rules, including the asset fields a location shows as
 * its own (`name` is the title of the asset). Request and response DTOs derive their fields from
 * this schema via `pick`.
 */
export const LocationBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  /** The place it lies in (its id); null at the top of the hierarchy. */
  parentId: uuidDto.nullable(),
  type: z.enum(LOCATION_TYPES),
  accessibility: z.enum(LOCATION_ACCESSIBILITIES),
  /** For restricted places the condition of entry, for hidden ones how they are found. */
  accessCondition: z.string().trim().min(1).max(LOCATION_ACCESS_CONDITION_MAX_LENGTH).nullable(),
  epithet: z.string().trim().min(1).max(LOCATION_EPITHET_MAX_LENGTH).nullable(),
  condition: z.enum(LOCATION_CONDITIONS),
  /** Markdown, shown to players; only the rendered `descriptionHtml` of a response is HTML. */
  description: z.string().max(LOCATION_DESCRIPTION_MAX_LENGTH),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNotes: z.string().trim().min(1).max(LOCATION_GM_NOTES_MAX_LENGTH).nullable(),
  /** Markdown players read once it is revealed. */
  secret: z.string().trim().min(1).max(LOCATION_SECRET_MAX_LENGTH).nullable(),
  secretRevealedAt: isoDateTimeDto.nullable(),
  connections: LocationConnectionsSchema,
  /** Ambience sounds (their assets) suggested while the group is here; never shown to players. */
  ambienceAssetIds: soundsFieldDto(AMBIENCE_FIELD_MAX),
});

export type LocationType = z.infer<typeof LocationBaseSchema>["type"];

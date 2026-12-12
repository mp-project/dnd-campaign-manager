import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import {
  LocationBaseSchema,
  LocationConnectionSchema,
} from "#src/modules/locations/domain/dto/BaseLocationDto";
import type { LocationNode, LocationWithAsset } from "#src/modules/locations/domain/repository/LocationsRepository";

/** A place named in another's answer: its path, the other end of a way. */
const LocationRefSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  name: LocationBaseSchema.shape.name,
  type: LocationBaseSchema.shape.type,
});

/**
 * A way as the place shows it: its own (`OUT`) and the ways of other places to it (`IN`), with the
 * place at the other end. Players get only ways to places they read, without the note.
 */
const LocationWaySchema = LocationConnectionSchema.omit({ targetId: true }).extend({
  direction: z.enum(["OUT", "IN"]),
  place: LocationRefSchema,
});

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/**
 * View for GMs, editors and administrators. `version` and the audit fields belong to the location,
 * `assetVersion` to its asset; changes send both back. `connections` are the place's own ways as
 * stored (for the editor), `ways` both directions with the places at the other end.
 */
export const ResponseLocationFullSchema = baseEntityResponseDto
  .extend(
    LocationBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      parentId: true,
      type: true,
      accessibility: true,
      accessCondition: true,
      epithet: true,
      condition: true,
      description: true,
      gmNotes: true,
      secret: true,
      secretRevealedAt: true,
      connections: true,
      ambienceAssetIds: true,
    }).shape,
  )
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    descriptionHtml: htmlDto,
    secretHtml: htmlDto.nullable(),
    /** The places it lies in, from the top down. */
    path: z.array(LocationRefSchema),
    ways: z.array(LocationWaySchema),
  });

export const ResponseUpdateLocationSchema = ResponseLocationFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * View for players, also the content of a share. Strict, so nothing else can leave the server: no
 * GM notes, unrevealed secret, audit data or places they don't read (the path skips them).
 */
const ResponseLocationPlayerSchema = LocationBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  type: true,
  accessibility: true,
  accessCondition: true,
  epithet: true,
  condition: true,
}).extend({
  view: z.literal("PLAYER"),
  /** The nearest place above it the player reads; null when none. */
  parentId: uuidDto.nullable(),
  updatedAt: isoDateTimeDto,
  descriptionHtml: htmlDto,
  /** The secret once revealed; null before. */
  secretHtml: htmlDto.nullable(),
  path: z.array(LocationRefSchema),
  ways: z.array(LocationWaySchema.omit({ note: true })),
});

export const ResponseLocationSchema = z.discriminatedUnion("view", [
  ResponseLocationFullSchema,
  ResponseLocationPlayerSchema,
]);

/** List entry for GMs and editors: enough to build the tree, filter and act; texts come with the detail. */
const ResponseLocationListItemFullSchema = ResponseLocationFullSchema.pick({
  view: true,
  id: true,
  version: true,
  updatedAt: true,
  assetId: true,
  assetVersion: true,
  name: true,
  summary: true,
  status: true,
  parentId: true,
  type: true,
  accessibility: true,
  epithet: true,
  condition: true,
});

/** List entry for players; `parentId` is the nearest place above it they read. */
const ResponseLocationListItemPlayerSchema = ResponseLocationPlayerSchema.pick({
  view: true,
  id: true,
  updatedAt: true,
  assetId: true,
  name: true,
  summary: true,
  parentId: true,
  type: true,
  accessibility: true,
  epithet: true,
  condition: true,
});

/** The whole hierarchy the viewer reads in one answer, by name. */
export const ResponseLocationListSchema = z.strictObject({
  data: z.array(
    z.discriminatedUnion("view", [ResponseLocationListItemFullSchema, ResponseLocationListItemPlayerSchema]),
  ),
});

/** The player view on its own, for shares (`ContentPlayerView.schema`). */
export const LocationPlayerViewSchema = ResponseLocationPlayerSchema;

export type ResponseLocationFullDto = z.infer<typeof ResponseLocationFullSchema>;
export type ResponseLocationPlayerDto = z.infer<typeof ResponseLocationPlayerSchema>;
export type ResponseLocationDto = z.infer<typeof ResponseLocationSchema>;
export type ResponseLocationListDto = z.infer<typeof ResponseLocationListSchema>;
type LocationRefDto = z.infer<typeof LocationRefSchema>;
export type LocationWayDto = z.infer<typeof LocationWaySchema>;

/** What the views add to a stored place: where it lies and its ways, already filtered for the reader. */
export type LocationSurroundings = {
  path: readonly LocationNode[];
  ways: readonly LocationWayDto[];
};

/** A way without the game master's note, for players. */
function withoutNote(way: LocationWayDto): Omit<LocationWayDto, "note"> {
  const shown: Partial<LocationWayDto> = { ...way };
  delete shown.note;
  return shown as Omit<LocationWayDto, "note">;
}

function toRef(node: Pick<LocationNode, "id" | "assetId" | "name" | "type">): LocationRefDto {
  return { id: node.id, assetId: node.assetId, name: node.name, type: node.type };
}

function secretHtmlOf(location: LocationWithAsset["location"], revealedOnly: boolean): string | null {
  if (location.secret === null || (revealedOnly && location.secretRevealedAt === null)) {
    return null;
  }

  return renderSafeMarkdown("MARKDOWN", location.secret);
}

export function toLocationFullResponse(
  { location, asset }: LocationWithAsset,
  surroundings: LocationSurroundings,
): ResponseLocationFullDto {
  return {
    view: "FULL",
    id: location.id,
    version: location.version,
    createdAt: location.createdAt.toISOString(),
    updatedAt: location.updatedAt.toISOString(),
    deletedAt: location.deletedAt?.toISOString() ?? null,
    createdBy: location.createdBy,
    updatedBy: location.updatedBy,
    assetId: location.assetId,
    assetVersion: asset.version,
    campaignId: location.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    parentId: location.parentId,
    type: location.locationType,
    accessibility: location.accessibility,
    accessCondition: location.accessCondition,
    epithet: location.epithet,
    condition: location.condition,
    description: location.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", location.description),
    gmNotes: location.gmNotes,
    secret: location.secret,
    secretHtml: secretHtmlOf(location, false),
    secretRevealedAt: location.secretRevealedAt?.toISOString() ?? null,
    connections: location.connections.map((connection) => ({ ...connection })),
    ambienceAssetIds: [...location.ambienceAssetIds],
    path: surroundings.path.map(toRef),
    ways: [...surroundings.ways],
  };
}

/** `parentId` is the nearest place above it the player reads (the last of `path`). */
export function toLocationPlayerResponse(
  { location, asset }: LocationWithAsset,
  surroundings: LocationSurroundings,
): ResponseLocationPlayerDto {
  return {
    view: "PLAYER",
    id: location.id,
    assetId: location.assetId,
    name: asset.title,
    summary: asset.summary,
    type: location.locationType,
    accessibility: location.accessibility,
    // How a hidden place is found is the game master's.
    accessCondition: location.accessibility === "RESTRICTED" ? location.accessCondition : null,
    epithet: location.epithet,
    condition: location.condition,
    parentId: surroundings.path.at(-1)?.id ?? null,
    updatedAt: location.updatedAt.toISOString(),
    descriptionHtml: renderSafeMarkdown("MARKDOWN", location.description),
    secretHtml: secretHtmlOf(location, true),
    path: surroundings.path.map(toRef),
    ways: surroundings.ways.map((way) => withoutNote(way)),
  };
}

export function toLocationListItemFull({ location, asset }: LocationWithAsset): ResponseLocationListDto["data"][number] {
  return {
    view: "FULL",
    id: location.id,
    version: location.version,
    updatedAt: location.updatedAt.toISOString(),
    assetId: location.assetId,
    assetVersion: asset.version,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    parentId: location.parentId,
    type: location.locationType,
    accessibility: location.accessibility,
    epithet: location.epithet,
    condition: location.condition,
  };
}

export function toLocationListItemPlayer(
  { location, asset }: LocationWithAsset,
  parentId: string | null,
): ResponseLocationListDto["data"][number] {
  return {
    view: "PLAYER",
    id: location.id,
    updatedAt: location.updatedAt.toISOString(),
    assetId: location.assetId,
    name: asset.title,
    summary: asset.summary,
    parentId,
    type: location.locationType,
    accessibility: location.accessibility,
    epithet: location.epithet,
    condition: location.condition,
  };
}

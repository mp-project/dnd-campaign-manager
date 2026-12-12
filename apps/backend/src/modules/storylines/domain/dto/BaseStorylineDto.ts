import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import { playlistFieldDto } from "#src/modules/audio/index";
import { optionalText, rowKeyDto, uniqueBy } from "#src/modules/storylines/domain/dto/StorylineRowDto";
import {
  conditionDepth,
  STORYLINE_CONDITION_MAX_DEPTH,
  StorylineConditionSchema,
} from "#src/modules/storylines/domain/StorylineCondition";
import {
  STORYLINE_ACT_SUMMARY_MAX_LENGTH,
  STORYLINE_ACT_TITLE_MAX_LENGTH,
  STORYLINE_ACTS_MAX,
  STORYLINE_CONNECTION_NOTE_MAX_LENGTH,
  STORYLINE_CONNECTIONS_MAX,
  STORYLINE_DESCRIPTION_MAX_LENGTH,
  STORYLINE_GM_NOTES_MAX_LENGTH,
  STORYLINE_ROUTE_COLORS,
  STORYLINE_ROUTE_DESCRIPTION_MAX_LENGTH,
  STORYLINE_ROUTE_NAME_MAX_LENGTH,
  STORYLINE_ROUTES_MAX,
  STORYLINE_STATES,
  STORYLINE_STRUCTURES,
} from "#src/modules/storylines/domain/entities/StorylinesTable";

/** An act groups scenes; the order of the list is the order of the acts. */
const StorylineActSchema = z.strictObject({
  key: rowKeyDto,
  title: z.string().trim().min(1).max(STORYLINE_ACT_TITLE_MAX_LENGTH),
  summary: optionalText(STORYLINE_ACT_SUMMARY_MAX_LENGTH),
});

/** A story path through the storyline (the honest way, the betrayal); connections are marked with one. */
const StorylineRouteSchema = z.strictObject({
  key: rowKeyDto,
  name: z.string().trim().min(1).max(STORYLINE_ROUTE_NAME_MAX_LENGTH),
  color: z.enum(STORYLINE_ROUTE_COLORS),
  description: optionalText(STORYLINE_ROUTE_DESCRIPTION_MAX_LENGTH),
});

/**
 * A way from one scene to another, taken at the named outcomes of the scene it starts from (none:
 * at every outcome). Several connections at one outcome: the game master picks at the table.
 * `condition` (stored only, evaluated later at the game table) says when it may be taken,
 * `routeKey` names the route of the storyline it belongs to; both null when left out.
 */
const StorylineConnectionSchema = z
  .strictObject({
    key: rowKeyDto,
    fromSectionId: uuidDto,
    toSectionId: uuidDto,
    outcomeKeys: z
      .array(rowKeyDto)
      .max(20)
      .refine((keys) => new Set(keys).size === keys.length, { message: "Each outcome once" }),
    note: optionalText(STORYLINE_CONNECTION_NOTE_MAX_LENGTH),
    condition: StorylineConditionSchema.nullable().default(null),
    routeKey: rowKeyDto.nullable().default(null),
  })
  .refine((value) => value.fromSectionId !== value.toSectionId, {
    message: "A scene doesn't lead to itself",
    path: ["toSectionId"],
  })
  .refine((value) => value.condition === null || conditionDepth(value.condition) <= STORYLINE_CONDITION_MAX_DEPTH, {
    message: `Conditions nest at most ${STORYLINE_CONDITION_MAX_DEPTH} deep`,
    path: ["condition"],
  });

export const StorylineActsSchema = z
  .array(StorylineActSchema)
  .max(STORYLINE_ACTS_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const StorylineRoutesSchema = z
  .array(StorylineRouteSchema)
  .max(STORYLINE_ROUTES_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const StorylineConnectionsSchema = z
  .array(StorylineConnectionSchema)
  .max(STORYLINE_CONNECTIONS_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"))
  .refine(
    ...uniqueBy(
      (entry: { fromSectionId: string; toSectionId: string }) => `${entry.fromSectionId}>${entry.toSectionId}`,
      "One connection per pair of scenes",
    ),
  );

/**
 * All storyline fields with their validation rules, including the asset fields a storyline shows as
 * its own (`name` is the title of the asset). Request and response DTOs derive from it via `pick`.
 */
export const StorylineBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  /** Linear: every scene but an end has at most one outcome and leads on at most one way. */
  structure: z.enum(STORYLINE_STRUCTURES),
  /** Where the storyline stands in the game; `status` is about the content. */
  state: z.enum(STORYLINE_STATES),
  /** Markdown; only the rendered `descriptionHtml` of a response is HTML. */
  description: z.string().max(STORYLINE_DESCRIPTION_MAX_LENGTH),
  /** Raw text, never rendered as HTML. */
  gmNotes: optionalText(STORYLINE_GM_NOTES_MAX_LENGTH),
  acts: StorylineActsSchema,
  routes: StorylineRoutesSchema,
  connections: StorylineConnectionsSchema,
  /** The playlist (its asset) that plays in scenes without their own; null: none. */
  playlistAssetId: playlistFieldDto,
});

import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { GameTableVisitBaseSchema, presentUserIdsDto } from "#src/modules/game-table/domain/dto/BaseGameTableDto";
import type { GameTableVisitRow } from "#src/modules/game-table/domain/repository/GameTableRepository";
import { ConditionCheckSchema } from "#src/modules/storylines/index";

const nameDto = z.string();

/** The running session with what its clock needs. */
const GameTableSessionSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  version: z.number().int().positive(),
  name: nameDto,
  number: z.number().int().min(1),
  startedAt: isoDateTimeDto,
  pausedAt: isoDateTimeDto.nullable(),
  pausedMs: z.number().int().min(0),
  presentUserIds: presentUserIdsDto,
});

/** `sectionName` by current name; null when the scene was deleted. */
const GameTableVisitSchema = GameTableVisitBaseSchema.extend({ sectionName: nameDto.nullable() });

/** A condition of the current scene against the game's state; `key` names variant or way. */
const keyedCheck = z.strictObject({ key: z.string(), check: ConditionCheckSchema });

/**
 * The current scene's decisions: which variant counts, which ways are open, which side scenes of the
 * storyline are possible. The contents themselves come with the storyline and its scene.
 */
const GameTableSceneSchema = z.strictObject({
  visitId: uuidDto,
  storylineId: uuidDto,
  sectionId: uuidDto,
  sectionAssetId: uuidDto,
  /** The first variant whose condition holds; null: the scene as it is. */
  activeVariantKey: z.string().nullable(),
  variants: z.array(keyedCheck),
  /** The ways out of the scene by connection key. */
  ways: z.array(keyedCheck),
  sideScenes: z.array(z.strictObject({ sectionId: uuidDto, visits: z.number().int().min(0), check: ConditionCheckSchema })),
});

/** A character of the group; `present` while its player sits at the table. */
const GameTableCharacterSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  name: nameDto,
  playerId: uuidDto.nullable(),
  present: z.boolean(),
  locationAssetId: uuidDto.nullable(),
});

/** A place somebody of the group has been to, the last visited first. */
const GameTablePlaceSchema = z.strictObject({
  assetId: uuidDto,
  name: nameDto,
  visitedBy: z.array(uuidDto),
  lastVisitedAt: isoDateTimeDto,
});

/** What the players' board shows, with the name as game master and editors know it; a picture by itself has no asset. */
const GameTableBoardSchema = z.strictObject({
  assetId: uuidDto.nullable(),
  assetType: z.string().nullable(),
  name: nameDto.nullable(),
  mediaId: uuidDto.nullable(),
  variantKey: z.string().nullable(),
  shownAt: isoDateTimeDto,
});

/**
 * The game table of a campaign. `session` is null while none runs; the playthrough, the current
 * scene and where the group is stay from session to session.
 */
export const ResponseGameTableSchema = z.strictObject({
  session: GameTableSessionSchema.nullable(),
  scene: GameTableSceneSchema.nullable(),
  /** Null: nothing is shown to the players. */
  board: GameTableBoardSchema.nullable(),
  /** Every scene played, in the order it happened; the last one may be the current one. */
  visits: z.array(GameTableVisitSchema),
  characters: z.array(GameTableCharacterSchema),
  places: z.array(GameTablePlaceSchema),
});

export type ResponseGameTableDto = z.infer<typeof ResponseGameTableSchema>;

export function toGameTableVisit(row: GameTableVisitRow, sectionName: string | null): ResponseGameTableDto["visits"][number] {
  return {
    id: row.id,
    sessionId: row.sessionId,
    storylineId: row.storylineId,
    sectionId: row.sectionId,
    sectionAssetId: row.sectionAssetId,
    sectionName,
    outcomeKey: row.outcomeKey,
    doneStepKeys: row.doneStepKeys,
    appliedEffectKeys: row.appliedEffectKeys,
    offPlan: row.offPlan,
    enteredAt: row.enteredAt.toISOString(),
    leftAt: row.leftAt?.toISOString() ?? null,
  };
}

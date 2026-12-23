import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { GameTableVisitBaseSchema, presentUserIdsDto } from "#src/modules/game-table/domain/dto/BaseGameTableDto";

/** Starts a planned session at the version the client saw, with who sits at the table. */
export const StartGameTableSchema = z.strictObject({
  sessionId: uuidDto,
  expectedVersion: z.number().int().positive(),
  presentUserIds: presentUserIdsDto,
});

export const PauseGameTableSchema = z.strictObject({ paused: z.boolean() });

export const ChangePresentSchema = z.strictObject({ presentUserIds: presentUserIdsDto });

/**
 * The visit the client saw as the current one (null: free play). A change of scene decided on an
 * outdated view is a 409 `sceneChanged`, so two people at the table never skip a scene together.
 */
const expectedVisitId = uuidDto.nullable();

/**
 * Goes on to a scene of any storyline, or into free play (`sectionId` null). `outcomeKey` notes the
 * outcome of the scene left; left out, the noted one stays (or the only one the way stands for).
 */
export const ChangeSceneSchema = z.strictObject({
  sectionId: uuidDto.nullable(),
  expectedVisitId,
  outcomeKey: GameTableVisitBaseSchema.shape.outcomeKey.optional(),
});

/** Takes the last change of scene back. */
export const TakeSceneBackSchema = z.strictObject({ expectedVisitId });

/** Notes the outcome of a scene, also of earlier ones (null: none), and ticks a step off or on again. */
export const UpdateGameTableVisitSchema = z
  .strictObject({
    outcomeKey: GameTableVisitBaseSchema.shape.outcomeKey.optional(),
    step: z.strictObject({ key: GameTableVisitBaseSchema.shape.doneStepKeys.element, done: z.boolean() }).optional(),
  })
  .refine((value) => value.outcomeKey !== undefined || value.step !== undefined, { message: "Nothing to change" });

/** Characters arrive at a place; null: where they are isn't known any more. */
export const MoveCharactersSchema = z.strictObject({
  characterAssetIds: z.array(uuidDto).min(1).max(50),
  locationAssetId: uuidDto.nullable(),
});

/**
 * What the players' board shows: story content, which all players see for good from then on, a
 * scene (`variantKey`: its variant), of which they see picture and text to read aloud, a character
 * (for whoever reads it), or one of the campaign's pictures (`mediaId`, only while it is shown).
 * Neither: nothing.
 */
export const ShowOnBoardSchema = z
  .strictObject({
    assetId: uuidDto.nullable(),
    variantKey: GameTableVisitBaseSchema.shape.outcomeKey.default(null),
    mediaId: uuidDto.nullable().default(null),
  })
  .refine((value) => !(value.assetId && value.mediaId), { message: "Content or a picture, not both", path: ["mediaId"] });

/** Takes over one effect of a scene played; an item goes to the character named here. */
export const ApplySceneEffectSchema = z.strictObject({ characterAssetId: uuidDto.nullable().default(null) });

export type ShowOnBoardDto = z.infer<typeof ShowOnBoardSchema>;
export type ApplySceneEffectDto = z.infer<typeof ApplySceneEffectSchema>;
export type StartGameTableDto = z.infer<typeof StartGameTableSchema>;
export type PauseGameTableDto = z.infer<typeof PauseGameTableSchema>;
export type ChangePresentDto = z.infer<typeof ChangePresentSchema>;
export type ChangeSceneDto = z.infer<typeof ChangeSceneSchema>;
export type TakeSceneBackDto = z.infer<typeof TakeSceneBackSchema>;
export type UpdateGameTableVisitDto = z.infer<typeof UpdateGameTableVisitSchema>;
export type MoveCharactersDto = z.infer<typeof MoveCharactersSchema>;

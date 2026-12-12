import { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { EMPTY_ENCOUNTER_REWARDS, EncounterBaseSchema } from "#src/modules/encounters/domain/dto/BaseEncounterDto";

/** The group of an encounter is named whole or not at all. */
export const partyRefinement: [
  (value: { partySize?: number | null | undefined; partyLevel?: number | null | undefined }) => boolean,
  { message: string; path: string[] },
] = [
  (value: { partySize?: number | null | undefined; partyLevel?: number | null | undefined }) =>
    value.partySize === undefined && value.partyLevel === undefined
      ? true
      : (value.partySize ?? null) === null
        ? (value.partyLevel ?? null) === null
        : (value.partyLevel ?? null) !== null,
  { message: "Name the group's size and level together", path: ["partyLevel"] },
];

/**
 * Asset and encounter are created in one action, always `PLANNED` without an outcome; the state
 * changes through its own route (it books the group's reputation).
 */
export const CreateEncounterSchema = EncounterBaseSchema.pick({ name: true })
  .extend({
    summary: EncounterBaseSchema.shape.summary.optional(),
    status: AssetEditableStatusSchema.default("ACTIVE"),
    type: EncounterBaseSchema.shape.type.default("COMBAT"),
    locationAssetId: EncounterBaseSchema.shape.locationAssetId.optional(),
    opposingAlignment: EncounterBaseSchema.shape.opposingAlignment.optional(),
    triggerTiming: EncounterBaseSchema.shape.triggerTiming.optional(),
    triggerText: EncounterBaseSchema.shape.triggerText.optional(),
    playlistAssetId: EncounterBaseSchema.shape.playlistAssetId.default(null),
    soundAssetIds: EncounterBaseSchema.shape.soundAssetIds.default([]),
    description: EncounterBaseSchema.shape.description.default(""),
    gmNotes: EncounterBaseSchema.shape.gmNotes.optional(),
    difficultyOverride: EncounterBaseSchema.shape.difficultyOverride.optional(),
    partySize: EncounterBaseSchema.shape.partySize.optional(),
    partyLevel: EncounterBaseSchema.shape.partyLevel.optional(),
    phases: EncounterBaseSchema.shape.phases.default([]),
    challenges: EncounterBaseSchema.shape.challenges.default([]),
    monsters: EncounterBaseSchema.shape.monsters.default([]),
    npcs: EncounterBaseSchema.shape.npcs.default([]),
    rewards: EncounterBaseSchema.shape.rewards.default(EMPTY_ENCOUNTER_REWARDS),
    battlemap: EncounterBaseSchema.shape.battlemap.optional(),
  })
  .refine(...partyRefinement);

/** A copy of an encounter, under another name if given. */
export const DuplicateEncounterSchema = z.strictObject({
  name: EncounterBaseSchema.shape.name.optional(),
});

export type CreateEncounterDto = z.infer<typeof CreateEncounterSchema>;
export type DuplicateEncounterDto = z.infer<typeof DuplicateEncounterSchema>;

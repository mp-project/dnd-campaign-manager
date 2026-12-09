import { z } from "zod";

import { StatBlockSchema } from "#src/modules/actors/index";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { MonsterBaseSchema } from "#src/modules/monsters/domain/dto/BaseMonsterDto";

/**
 * Asset, monster and stat block are created in one action; links and pictures follow through the
 * link and media routes. Parts of the stat block not sent take the values of a new one.
 */
export const CreateMonsterSchema = MonsterBaseSchema.pick({ name: true }).extend({
  summary: MonsterBaseSchema.shape.summary.optional(),
  status: AssetEditableStatusSchema.default("ACTIVE"),
  challengeRating: MonsterBaseSchema.shape.challengeRating.default("1"),
  experiencePoints: MonsterBaseSchema.shape.experiencePoints.optional(),
  habitats: MonsterBaseSchema.shape.habitats.default([]),
  epithet: MonsterBaseSchema.shape.epithet.optional(),
  description: MonsterBaseSchema.shape.description.default(""),
  gmNotes: MonsterBaseSchema.shape.gmNotes.optional(),
  loot: MonsterBaseSchema.shape.loot.prefault({}),
  knowledge: MonsterBaseSchema.shape.knowledge.default("APPEARANCE"),
  revealedSections: MonsterBaseSchema.shape.revealedSections.default([]),
  statBlock: StatBlockSchema.prefault({}),
});

/** A copy of a monster: under its own name, else the source's. */
export const DuplicateMonsterSchema = z.strictObject({
  name: MonsterBaseSchema.shape.name.optional(),
});

export type CreateMonsterDto = z.infer<typeof CreateMonsterSchema>;
export type DuplicateMonsterDto = z.infer<typeof DuplicateMonsterSchema>;

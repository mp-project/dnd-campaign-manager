import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { CHALLENGE_RATING_CODES, CURRENCIES } from "#core/rules/vocabulary";
import { AssetBaseSchema } from "#src/modules/assets/index";
import {
  MONSTER_DESCRIPTION_MAX_LENGTH,
  MONSTER_EPITHET_MAX_LENGTH,
  MONSTER_EXPERIENCE_MAX,
  MONSTER_GM_NOTES_MAX_LENGTH,
  MONSTER_HABITATS,
  MONSTER_KNOWLEDGE_LEVELS,
  MONSTER_REVEALED_SECTIONS,
} from "#src/modules/monsters/domain/entities/MonstersTable";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

const MONSTER_LOOT_MAX = 30;

/** A number or dice, optionally multiplied and with a bonus: `3`, `2d6`, `4d6 x 10`, `1d4 + 1`. */
const QUANTITY_EXPRESSION = /^(?:\d{1,5}|\d{1,2}d(?:4|6|8|10|12|20|100)(?:\s*[x*]\s*\d{1,5})?(?:\s*[+-]\s*\d{1,5})?)$/;

const quantityDto = z.string().trim().regex(QUANTITY_EXPRESSION, { message: "Use a number or dice such as 2d6 x 10" });

/** An item of the compendium the monster may carry, with the chance (in percent) that it does. */
const LootItemSchema = z.strictObject({
  itemAssetId: uuidDto,
  quantity: quantityDto.default("1"),
  chance: z.number().int().min(1).max(100).default(100),
});

const LootCoinsSchema = z.strictObject({
  currency: z.enum(CURRENCIES),
  amount: quantityDto,
});

export const MonsterLootSchema = z.strictObject({
  items: z
    .array(LootItemSchema)
    .max(MONSTER_LOOT_MAX)
    .refine((items) => new Set(items.map((item) => item.itemAssetId)).size === items.length, {
      message: "Each item once",
    })
    .default([]),
  coins: z
    .array(LootCoinsSchema)
    .max(CURRENCIES.length)
    .refine((coins) => new Set(coins.map((entry) => entry.currency)).size === coins.length, {
      message: "Each currency once",
    })
    .default([]),
});

/** Where an imported monster comes from. */
const MonsterSourceRefSchema = z.strictObject({
  source: z.string().min(1).max(80),
  key: z.string().min(1).max(160),
});

/**
 * All monster fields with their validation rules, including the asset fields a monster shows as its
 * own (`name` is the title of the asset). Request and response DTOs derive their fields from this
 * schema via `pick`; the stat block has its own schema (actors).
 */
export const MonsterBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  challengeRating: z.enum(CHALLENGE_RATING_CODES),
  /** Replaces the experience of the challenge rating. */
  experiencePoints: z.number().int().min(0).max(MONSTER_EXPERIENCE_MAX).nullable(),
  habitats: z
    .array(z.enum(MONSTER_HABITATS))
    .max(MONSTER_HABITATS.length)
    .refine((habitats) => new Set(habitats).size === habitats.length, { message: "Each habitat once" }),
  epithet: optionalText(MONSTER_EPITHET_MAX_LENGTH),
  /** Markdown, shown to players; only the rendered `descriptionHtml` of a response is HTML. */
  description: z.string().max(MONSTER_DESCRIPTION_MAX_LENGTH),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNotes: optionalText(MONSTER_GM_NOTES_MAX_LENGTH),
  loot: MonsterLootSchema,
  sourceRef: MonsterSourceRefSchema.nullable(),
  knowledge: z.enum(MONSTER_KNOWLEDGE_LEVELS),
  revealedSections: z
    .array(z.enum(MONSTER_REVEALED_SECTIONS))
    .max(MONSTER_REVEALED_SECTIONS.length)
    .refine((sections) => new Set(sections).size === sections.length, { message: "Each section once" }),
});

import { z } from "zod";

import { uuidDto } from "#core/http/dto";

/** Most pieces of one stack; the items module refuses more. */
const QUANTITY_MAX = 1_000_000;
/** Most charges an item holds; the items module refuses more. */
const CHARGES_MAX = 1_000;

const expectedVersion = z.number().int().positive();

/** An item of the compendium the character gets: one stack of it (several pieces only for stackable items). */
export const AddInventoryItemSchema = z.strictObject({
  itemAssetId: uuidDto,
  quantity: z.number().int().min(1).max(QUANTITY_MAX).default(1),
  customName: z.string().trim().min(1).max(200).nullable().default(null),
  /** What it is made of, for magic weapons and armor that leave the base open; may be chosen later. */
  baseItemAssetId: uuidDto.nullable().default(null),
});

/**
 * One change of an item the character holds, with the item's version (strict: 412 when it changed
 * meanwhile). `GIVE` moves the item, or `quantity` pieces of the stack, to another character of
 * the campaign; `REMOVE` takes it out of the game.
 */
export const ChangeInventoryItemSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("EQUIP"), equipped: z.boolean(), expectedVersion }),
  z.strictObject({ action: z.literal("ATTUNE"), attuned: z.boolean(), expectedVersion }),
  z.strictObject({
    action: z.literal("QUANTITY"),
    delta: z
      .number()
      .int()
      .min(-QUANTITY_MAX)
      .max(QUANTITY_MAX)
      .refine((value) => value !== 0, { message: "A change can't be 0" }),
    expectedVersion,
  }),
  z.strictObject({ action: z.literal("USE_CHARGES"), amount: z.number().int().min(1).max(CHARGES_MAX).default(1), expectedVersion }),
  z.strictObject({ action: z.literal("SET_CHARGES"), current: z.number().int().min(0).max(CHARGES_MAX), expectedVersion }),
  z.strictObject({ action: z.literal("RENAME"), customName: z.string().trim().min(1).max(200).nullable(), expectedVersion }),
  /** Where the character has it at hand ("belt"); null: back into the pack. */
  z.strictObject({ action: z.literal("QUICK_ACCESS"), place: z.string().trim().min(1).max(60).nullable(), expectedVersion }),
  /** What a magic weapon or armor is made of ("Weapon +1" as a longsword); null: open again. */
  z.strictObject({ action: z.literal("BASE"), baseItemAssetId: uuidDto.nullable(), expectedVersion }),
  z.strictObject({
    action: z.literal("GIVE"),
    characterId: uuidDto,
    quantity: z.number().int().min(1).max(QUANTITY_MAX).optional(),
    expectedVersion,
  }),
  z.strictObject({ action: z.literal("REMOVE"), expectedVersion }),
  /** Game master and editors: the character's player knows the item from now on (its name, what it does). */
  z.strictObject({ action: z.literal("IDENTIFY") }),
]);

export type AddInventoryItemDto = z.infer<typeof AddInventoryItemSchema>;
export type ChangeInventoryItemDto = z.infer<typeof ChangeInventoryItemSchema>;

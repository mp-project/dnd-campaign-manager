import type { LevelProgress } from "#src/modules/characters/domain/LevelProgress";
import { PROGRESSION_MODES } from "#src/modules/campaign-settings/index";
import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { ABILITIES, SKILLS } from "#core/rules/vocabulary";
import { SPELL_ORIGINS } from "#src/modules/characters/domain/CharacterState";
import { CharacterBaseSchema } from "#src/modules/characters/domain/dto/BaseCharacterDto";
import type { CharacterWithAsset } from "#src/modules/characters/domain/repository/CharactersRepository";
import type { CharacterChoice } from "#src/modules/characters/service/CharacterChoicesService";
import type { ResolvedCharacter } from "#src/modules/characters/service/CharacterSheetService";
import { ResponseResolvedFeatureSchema } from "#src/modules/features/index";
import { type ResponseCharacterStateDto, ResponseCharacterStateSchema } from "#src/modules/characters/domain/dto/ResponseCharacterStateDto";

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/** A computed value and what the sheet shows: an override wins over the computed one. */
const SheetValueSchema = z.strictObject({
  value: z.number().int(),
  computed: z.number().int(),
  overridden: z.boolean(),
});

const ProficiencyRefSchema = z.strictObject({ code: z.string().nullable(), assetId: uuidDto.nullable() });

/** The values of the sheet, computed when read; see `computeSheet`. */
const CharacterSheetSchema = z.strictObject({
  /** The sum of the class levels (0 without classes). */
  level: z.number().int(),
  abilities: z.array(
    z.strictObject({
      ability: z.enum(ABILITIES),
      base: z.number().int(),
      increase: z.number().int(),
      score: z.number().int(),
      modifier: z.number().int(),
    }),
  ),
  proficiencyBonus: SheetValueSchema,
  savingThrows: z.array(SheetValueSchema.extend({ ability: z.enum(ABILITIES), proficient: z.boolean() })),
  skills: z.array(
    SheetValueSchema.extend({
      skill: z.enum(SKILLS),
      ability: z.enum(ABILITIES),
      proficiency: z.enum(["NONE", "PROFICIENT", "EXPERTISE"]),
    }),
  ),
  passivePerception: SheetValueSchema,
  initiative: SheetValueSchema,
  armorClass: SheetValueSchema,
  hitPoints: z.strictObject({
    max: SheetValueSchema,
    hitDice: z.array(z.strictObject({ die: z.string(), count: z.number().int() })),
  }),
  /** Distances in feet. */
  speed: z.strictObject({
    walk: SheetValueSchema.nullable(),
    other: z.array(z.strictObject({ mode: z.string(), distance: z.number().int().nullable() })),
  }),
  senses: z.array(z.strictObject({ sense: z.string(), range: z.number() })),
  proficiencies: z.strictObject({
    armor: z.array(ProficiencyRefSchema),
    weapons: z.array(ProficiencyRefSchema),
    tools: z.array(ProficiencyRefSchema),
    languages: z.array(z.string()),
  }),
  defenses: z.strictObject({
    resistances: z.array(z.string()),
    immunities: z.array(z.string()),
    vulnerabilities: z.array(z.string()),
    conditionImmunities: z.array(z.string()),
  }),
  advantages: z.array(z.strictObject({ mode: z.enum(["ADVANTAGE", "DISADVANTAGE"]), on: z.string() })),
});

const SheetSourceSchema = z.enum(["SPECIES", "BACKGROUND", "CLASS", "SUBCLASS", "FEAT", "ITEM"]);

/** An attack with an equipped weapon; nothing is rolled. `name` is null for an item the reader hasn't identified and knows no name of. */
const SheetAttackSchema = z.strictObject({
  instanceId: uuidDto,
  itemAssetId: uuidDto.nullable(),
  name: z.string().nullable(),
  combatType: z.string().nullable(),
  attackBonus: z.number().int().nullable(),
  proficient: z.boolean().nullable(),
  damage: z.strictObject({
    dice: z.strictObject({ count: z.number().int(), faces: z.number().int() }).nullable(),
    fixed: z.number().int().nullable(),
    bonus: z.number().int().nullable(),
    damageType: z.string().nullable(),
  }),
  versatileDiceFaces: z.number().int().nullable(),
  properties: z.array(z.string()),
  mastery: z.string().nullable(),
  range: z.strictObject({ normal: z.number(), long: z.number() }).nullable(),
});

/**
 * An item the character holds. For a reader who hasn't identified it (a player, an unreleased item
 * the game master gave) only what anybody can see: `itemAssetId` null, the name they know it by
 * (null without one), nothing magical.
 */
const CharacterInventoryEntrySchema = z.strictObject({
  id: uuidDto,
  version: z.number().int().positive(),
  identified: z.boolean(),
  itemAssetId: uuidDto.nullable(),
  name: z.string().nullable(),
  customName: z.string().nullable(),
  category: z.string(),
  /** A magic weapon or armor whose base is chosen for each piece; `baseItem` is the one chosen. */
  choosesBase: z.boolean(),
  baseItem: z.strictObject({ assetId: uuidDto, name: z.string() }).nullable(),
  weight: z.number().nullable(),
  stackable: z.boolean(),
  quantity: z.number().int(),
  condition: z.string(),
  equipped: z.boolean(),
  attuned: z.boolean(),
  /** Where it is at hand ("belt"); null: in the pack. */
  quickAccess: z.string().nullable(),
  attunementRequired: z.boolean(),
  magical: z.boolean(),
  currentCharges: z.number().int().nullable(),
  chargesMaximum: z.number().int().nullable(),
  notes: z.string().nullable(),
});

/** What the character is built of, the sheet computed from it, and what is still open. */
const CharacterComputedSchema = z.strictObject({
  sheet: CharacterSheetSchema,
  /** The size the species gives (or the chosen one); null without species. */
  size: z.string().nullable(),
  creatureType: z.string().nullable(),
  features: z.array(
    z.strictObject({
      source: SheetSourceSchema,
      sourceAssetId: uuidDto,
      grantKey: z.string(),
      featureAssetId: uuidDto,
      level: z.number().int().nullable(),
      status: z.string(),
      resolved: ResponseResolvedFeatureSchema.nullable(),
    }),
  ),
  /** Each casting class at its level: how it prepares, what its table allows, save DC and attack bonus. */
  spellcasting: z.array(
    z.strictObject({
      classKey: z.string(),
      source: z.enum(["CLASS", "SUBCLASS"]),
      sourceAssetId: uuidDto,
      classLevel: z.number().int(),
      castingType: z.string(),
      spellcastingAbility: z.string().nullable(),
      preparationMode: z.string(),
      spellListAssetId: uuidDto.nullable(),
      /** The list's id for the spell catalog's `list` filter; null when the viewer can't read it. */
      spellListId: uuidDto.nullable(),
      /** Highest spell level the class's table casts; 0: cantrips only. */
      maxSpellLevel: z.number().int(),
      cantripsKnown: z.number().int().nullable(),
      spellsKnown: z.number().int().nullable(),
      preparedSpells: z.number().int().nullable(),
      saveDc: z.number().int().nullable(),
      attackBonus: z.number().int().nullable(),
    }),
  ),
  /** The character's spells: chosen cantrips, known or spellbook spells, and those subclasses, feats and features give. */
  spells: z.array(
    z.strictObject({
      spellAssetId: uuidDto,
      spellId: uuidDto,
      name: z.string(),
      level: z.number().int(),
      school: z.string(),
      concentration: z.boolean(),
      ritual: z.boolean(),
      origin: z.enum(SPELL_ORIGINS),
      source: z.enum(["CLASS", "SUBCLASS", "FEAT", "SPECIES", "BACKGROUND"]),
      sourceAssetId: uuidDto,
      classKey: z.string().nullable(),
    }),
  ),
  spellSlots: z.strictObject({
    slots: z.array(z.strictObject({ level: z.number().int(), max: z.number().int() })),
    pact: z.strictObject({ level: z.number().int(), max: z.number().int() }).nullable(),
  }),
  editionYear: z.number().int(),
  /** Attacks of equipped weapons. */
  attacks: z.array(SheetAttackSchema),
  /** Spells the character's identified items let it cast while they are in the state they need. */
  itemSpells: z.array(
    z.strictObject({
      instanceId: uuidDto,
      itemAssetId: uuidDto,
      spellAssetId: uuidDto,
      chargeCost: z.number().int(),
      castAtLevel: z.number().int().nullable(),
      saveDc: z.number().int().nullable(),
      attackBonus: z.number().int().nullable(),
      available: z.boolean(),
    }),
  ),
  /** Pounds carried and how much the character can carry (strength × 15). */
  carrying: z.strictObject({ weight: z.number(), capacity: z.number() }),
  /** Stored answers that no longer fit and sources that are gone; they never refuse a read. */
  issues: z.array(
    z.strictObject({
      path: z.array(z.union([z.string(), z.number()])),
      code: z.string(),
      message: z.string(),
    }),
  ),
});

/**
 * A choice the build asks, with its options and the answers given; see `CharacterChoice` for the
 * kinds and where the answers go (`path`, for features the row `featureChoice`).
 */
const CharacterChoiceSchema = z.strictObject({
  id: z.string(),
  source: SheetSourceSchema,
  sourceAssetId: uuidDto,
  kind: z.enum(["SIZE", "VARIANTS", "SUBCLASS", "OPTIONS", "PROFICIENCY", "ABILITY_INCREASE", "FEAT", "FEATURE"]),
  path: z.array(z.union([z.string(), z.number()])),
  featureChoice: z.strictObject({ grantKey: z.string(), choiceKey: z.string() }).nullable(),
  label: z.string().nullable(),
  choiceType: z.string().nullable(),
  level: z.number().int().nullable(),
  minimum: z.number().int(),
  maximum: z.number().int(),
  options: z.array(z.strictObject({ value: z.string(), label: z.string().nullable(), assetId: uuidDto.nullable() })),
  assetTypes: z.array(z.string()),
  featCategories: z.array(z.string()),
  resets: z.array(z.string()),
  allocation: z.strictObject({ total: z.number().int(), maximumPerAbility: z.number().int() }).nullable(),
  selected: z.array(z.string()),
  open: z.boolean(),
});

/** Content a character names (species, classes, background), by its asset and current name. */
const CharacterRefSchema = z.strictObject({ assetId: uuidDto, name: z.string() });

/** The names of what the character is built of, for lists and the group view; null where nobody reads it. */
const CharacterNamedSchema = z.strictObject({
  species: CharacterRefSchema.nullable(),
  background: CharacterRefSchema.nullable(),
  classes: z.array(
    z.strictObject({
      class: CharacterRefSchema.nullable(),
      subclass: CharacterRefSchema.nullable(),
      level: z.number().int(),
    }),
  ),
  /** The sum of the class levels. */
  level: z.number().int(),
});

/**
 * View for the player the character belongs to, game master, editors and administrators.
 * `version` and the audit fields belong to the character, `assetVersion` to its asset; changes send
 * them back. `gmNotes` is null for the player.
 */
export const ResponseCharacterFullSchema = baseEntityResponseDto
  .extend(
    CharacterBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      playerId: true,
      abilityMethod: true,
      abilities: true,
      species: true,
      background: true,
      classes: true,
      feats: true,
      overrides: true,
      experience: true,
      milestoneLevel: true,
      alignment: true,
      age: true,
      height: true,
      weight: true,
      appearance: true,
      personality: true,
      ideals: true,
      bonds: true,
      flaws: true,
      backstory: true,
      gmNotes: true,
    }).shape,
  )
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    named: CharacterNamedSchema,
    computed: CharacterComputedSchema,
    /** Every choice the build asks, answered or still open. */
    choices: z.array(CharacterChoiceSchema),
    /** The live state at the table against the sheet's maxima. */
    state: ResponseCharacterStateSchema,
    /** What the character holds, oldest first. */
    inventory: z.array(CharacterInventoryEntrySchema),
    /** How far the character may advance: experience, the level available, whether it may level up now. */
    progress: z.strictObject({
      mode: z.enum(PROGRESSION_MODES),
      experience: z.number().int(),
      level: z.number().int(),
      availableLevel: z.number().int(),
      nextLevelAt: z.number().int().nullable(),
      canLevelUp: z.boolean(),
      rollHitPoints: z.boolean(),
      /** Each class row's code (the sheet's look follows it), hit die and fixed hit points per level, so a level-up needs no catalog read. */
      classes: z.array(z.strictObject({ key: z.string(), code: z.string(), hitDie: z.string(), fixedHitPoints: z.number().int() })),
    }),
    appearanceHtml: htmlDto.nullable(),
    backstoryHtml: htmlDto.nullable(),
  });

export const ResponseUpdateCharacterSchema = ResponseCharacterFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * View for the other players of the group: who the character is, nothing of its values. Strict, so
 * nothing else can leave the server.
 */
const ResponseCharacterGroupSchema = CharacterBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  playerId: true,
})
  .extend(CharacterNamedSchema.shape)
  .extend({
    view: z.literal("GROUP"),
    updatedAt: isoDateTimeDto,
  });

export const ResponseCharacterSchema = z.discriminatedUnion("view", [
  ResponseCharacterFullSchema,
  ResponseCharacterGroupSchema,
]);

/** List entry for those who see the whole character: enough to show and act; values come with the detail. */
const ResponseCharacterListItemFullSchema = ResponseCharacterFullSchema.pick({
  view: true,
  id: true,
  version: true,
  updatedAt: true,
  assetId: true,
  assetVersion: true,
  name: true,
  summary: true,
  status: true,
  playerId: true,
}).extend(CharacterNamedSchema.shape);

/** Every character the viewer reads in one answer, by name; others' characters in the group view. */
/** A build computed without storing it, for the wizard: names, values and every choice. */
export const ResponseCharacterPreviewSchema = z.strictObject({
  named: CharacterNamedSchema,
  computed: CharacterComputedSchema,
  choices: z.array(CharacterChoiceSchema),
});

export const ResponseCharacterListSchema = z.strictObject({
  data: z.array(z.discriminatedUnion("view", [ResponseCharacterListItemFullSchema, ResponseCharacterGroupSchema])),
});

export type ResponseCharacterFullDto = z.infer<typeof ResponseCharacterFullSchema>;
export type ResponseCharacterDto = z.infer<typeof ResponseCharacterSchema>;
export type ResponseCharacterListDto = z.infer<typeof ResponseCharacterListSchema>;
export type ResponseCharacterPreviewDto = z.infer<typeof ResponseCharacterPreviewSchema>;
type ResponseCharacterGroupDto = z.infer<typeof ResponseCharacterGroupSchema>;
type ResponseCharacterListItemFullDto = z.infer<typeof ResponseCharacterListItemFullSchema>;
export type CharacterNamedDto = z.infer<typeof CharacterNamedSchema>;
export type CharacterInventoryEntryDto = z.infer<typeof CharacterInventoryEntrySchema>;
type CharacterComputedDto = z.infer<typeof CharacterComputedSchema>;

/** The computed sheet as it leaves the server: the held items' rows and the bonuses already in attacks and castings stay inside. */
export function toComputedResponse(computed: ResolvedCharacter): CharacterComputedDto {
  const sheet: Partial<ResolvedCharacter["sheet"]> = { ...computed.sheet };
  delete sheet.attackBonuses;
  delete sheet.spellBonuses;
  const shown: Partial<Omit<ResolvedCharacter, "sheet">> & { sheet: typeof sheet } = { ...computed, sheet };
  delete shown.items;
  delete shown.backgroundEquipment;
  delete shown.levelThresholds;
  delete shown.classHitPoints;
  return shown as CharacterComputedDto;
}

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

const markdown = (text: string | null) => (text === null ? null : renderSafeMarkdown("MARKDOWN", text));

export function toCharacterFullResponse(
  found: CharacterWithAsset,
  input: {
    named: CharacterNamedDto;
    computed: ResolvedCharacter;
    choices: CharacterChoice[];
    state: ResponseCharacterStateDto;
    seesGmNotes: boolean;
    inventory: CharacterInventoryEntryDto[];
    progress: LevelProgress;
  },
): ResponseCharacterFullDto {
  const { character, asset } = found;

  return {
    view: "FULL",
    id: character.id,
    version: character.version,
    createdAt: character.createdAt.toISOString(),
    updatedAt: character.updatedAt.toISOString(),
    deletedAt: character.deletedAt?.toISOString() ?? null,
    createdBy: character.createdBy,
    updatedBy: character.updatedBy,
    assetId: asset.id,
    assetVersion: asset.version,
    campaignId: character.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    playerId: character.playerId,
    abilityMethod: character.abilityMethod,
    abilities: character.abilities as ResponseCharacterFullDto["abilities"],
    species: character.species as ResponseCharacterFullDto["species"],
    background: character.background as ResponseCharacterFullDto["background"],
    // Rows stored before a part of the class row existed get it empty.
    classes: character.classes.map((row) => ({ ...row, cantrips: row.cantrips ?? [], spells: row.spells ?? [] })) as ResponseCharacterFullDto["classes"],
    feats: character.feats,
    overrides: character.overrides as ResponseCharacterFullDto["overrides"],
    experience: character.experience,
    milestoneLevel: character.milestoneLevel,
    alignment: character.alignment,
    age: character.age,
    height: character.height,
    weight: character.weight,
    appearance: character.appearance,
    personality: character.personality,
    ideals: character.ideals,
    bonds: character.bonds,
    flaws: character.flaws,
    backstory: character.backstory,
    gmNotes: input.seesGmNotes ? character.gmNotes : null,
    named: input.named,
    computed: toComputedResponse(input.computed),
    choices: input.choices,
    state: input.state,
    inventory: input.inventory,
    progress: {
      ...input.progress,
      classes: input.computed.classHitPoints.map((entry) => ({ key: entry.key, code: entry.code, hitDie: entry.hitDie, fixedHitPoints: entry.fixed })),
    },
    appearanceHtml: markdown(character.appearance),
    backstoryHtml: markdown(character.backstory),
  };
}

export function toCharacterGroupResponse(found: CharacterWithAsset, named: CharacterNamedDto): ResponseCharacterGroupDto {
  return {
    view: "GROUP",
    id: found.character.id,
    assetId: found.asset.id,
    name: found.asset.title,
    summary: found.asset.summary,
    playerId: found.character.playerId,
    updatedAt: found.character.updatedAt.toISOString(),
    ...named,
  };
}

export function toCharacterListItemFull(found: CharacterWithAsset, named: CharacterNamedDto): ResponseCharacterListItemFullDto {
  return {
    view: "FULL",
    id: found.character.id,
    version: found.character.version,
    updatedAt: found.character.updatedAt.toISOString(),
    assetId: found.asset.id,
    assetVersion: found.asset.version,
    name: found.asset.title,
    summary: found.asset.summary,
    status: found.asset.status,
    playerId: found.character.playerId,
    ...named,
  };
}

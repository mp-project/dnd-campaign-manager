import { z } from "zod";

import type { AppDatabase } from "#core/db/pool";
import { CharacterBaseSchema } from "#src/modules/characters/domain/dto/BaseCharacterDto";
import { warnFallback } from "#core/log/warnFallback";
import { type CreateCharacterDto, CreateCharacterSchema } from "#src/modules/characters/domain/dto/CreateCharacterDto";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";
import type { CreateCharacterUseCase } from "#src/modules/characters/useCase/CreateCharacterUseCase";
import type { TakeOverCharacterProgressUseCase } from "#src/modules/characters/useCase/TakeOverCharacterProgressUseCase";
import type { UpdateCharacterUseCase } from "#src/modules/characters/useCase/UpdateCharacterUseCase";
import {
  assetFieldsOf,
  type ImportExportModuleDependencies,
  type ImportRefs,
  listOf,
  RULE_ASSET_TYPES,
} from "#src/modules/import-export/index";

/** Fields of a build part holding answers; dropped when the rules here refuse them. */
const ANSWER_KEYS = new Set([
  "choices",
  "abilityAllocations",
  "proficiencyChoices",
  "featureChoices",
  "featChoices",
  "featFeatChoices",
  "subclassChoices",
  "subclassFeatureChoices",
  "cantrips",
  "spells",
]);

const DESCRIPTION_KEYS = ["alignment", "age", "height", "weight", "appearance", "personality", "ideals", "bonds", "flaws", "backstory", "gmNotes"] as const;

/**
 * Characters of `characters.json`, only as part of a whole campaign and without a player: built
 * through the characters' own create (the rules of this campaign decide), every id of the build
 * moved to the content built here (or global content found for it). Answers the rules here refuse
 * are left out (`ANSWERS_DROPPED`), so the character stands with open choices; experience and
 * milestone follow as exported. Live state and items come with their own files.
 */
export function registerCharacterImport(
  importExport: ImportExportModuleDependencies,
  service: CharactersService,
  useCases: { create: CreateCharacterUseCase; update: UpdateCharacterUseCase; takeOverProgress: TakeOverCharacterProgressUseCase },
): void {
  importExport.imports.registerType<CreateCharacterDto>({
    module: "characters",
    file: "characters",
    assetType: "PLAYER_CHARACTER",
    schema: CreateCharacterSchema,
    campaignOnly: true,
    recordSchema: z
      .strictObject({
        ...CreateCharacterSchema.shape,
        experience: CharacterBaseSchema.shape.experience.optional(),
        milestoneLevel: CharacterBaseSchema.shape.milestoneLevel.optional(),
      })
      .omit({ playerId: true, startingEquipment: true, carriedOver: true }),
    toCommand: (record, refs) => ({
      ...assetFieldsOf(record),
      abilities: record.abilities,
      abilityMethod: record.abilityMethod ?? undefined,
      ...buildOf(record, refs),
      overrides: record.overrides ?? undefined,
      ...Object.fromEntries(DESCRIPTION_KEYS.map((key) => [key, record[key] ?? undefined])),
    }),
    example: {
      asset: { title: "Mira Sturmfeder", status: "ACTIVE" },
      abilities: { str: 10, dex: 14, con: 12, int: 13, wis: 15, cha: 8 },
      abilityMethod: "STANDARD_ARRAY",
      classes: [],
      experience: 0,
    },
    async create(writer, command, record) {
      const path = { campaignId: writer.campaignId };
      let issues: { path: string; code: "ANSWERS_DROPPED" }[] | undefined;
      let created;

      try {
        created = await useCases.create.execute(writer.context, { ...path, command });
      } catch (error) {
        const stripped = withoutAnswers(command);
        if (JSON.stringify(stripped) === JSON.stringify(command)) throw error;
        created = await useCases.create.execute(writer.context, { ...path, command: stripped });
        issues = [{ path: "classes", code: "ANSWERS_DROPPED" }];
      }
      const experience = typeof record.experience === "number" ? record.experience : 0;
      const milestoneLevel = typeof record.milestoneLevel === "number" ? record.milestoneLevel : null;

      if (experience > 0 || milestoneLevel !== null) {
        try {
          await useCases.takeOverProgress.execute(writer.context, { characterId: created.id, experience, milestoneLevel });
        } catch (error) {
          // The character stands; its progress starts over, which the game master sees on the sheet.
          warnFallback(error, "The progress of a character of a campaign import was refused", { campaignId: writer.campaignId });
        }
      }

      return { assetId: created.assetId, id: created.id, ...(issues ? { issues } : {}) };
    },
    async update(writer, assetId, command) {
      const found = await service.repository.findByAssetId(writer.db, assetId);
      if (!found) return;
      const fields: Partial<CreateCharacterDto> = { ...command };

      delete fields.startingEquipment;
      delete fields.carriedOver;
      delete fields.playerId;
      await useCases.update.execute(writer.context, {
        campaignId: writer.campaignId,
        characterId: found.character.id,
        command: { ...fields, expectedVersion: found.character.version, expectedAssetVersion: found.asset.version },
      });
    },
    rowIdsOf: (db: AppDatabase, assetIds) => service.repository.findIdsByAssetIds(db, assetIds),
  });
}

/** The build parts with their content moved; a part whose source didn't come along is left out. */
function buildOf(record: Record<string, unknown>, refs: ImportRefs) {
  const species = remapped(refs, "species", record.species) as Record<string, unknown> | null;
  const background = remapped(refs, "background", record.background) as Record<string, unknown> | null;

  return {
    species: species?.speciesAssetId ? species : null,
    background: background?.backgroundAssetId ? background : null,
    classes: listOf(remapped(refs, "classes", record.classes)).filter((row) => row.classAssetId),
    feats: listOf(remapped(refs, "feats", record.feats)).filter((row) => row.featAssetId),
  };
}

/** What the build's own fields name; answers may name any rule content. */
const BUILD_TYPES: Readonly<Record<string, readonly string[]>> = {
  speciesAssetId: ["SPECIES"],
  variantAssetIds: ["SPECIES_VARIANT"],
  backgroundAssetId: ["BACKGROUND"],
  classAssetId: ["CLASS"],
  subclassAssetId: ["SUBCLASS"],
  featAssetId: ["FEAT"],
  cantrips: ["SPELL"],
  spells: ["SPELL"],
};

/** Keys of answers and grants, never ids of content. */
const KEY_FIELDS = new Set(["key", "grantKey", "choiceKey"]);

/** Every id in the value moved to content here: left out of lists, null elsewhere when missing. */
function remapped(refs: ImportRefs, path: string, value: unknown, types: readonly string[] = RULE_ASSET_TYPES): unknown {
  if (refs.names(value)) return refs.asset(path, value, types);
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => {
      const moved = remapped(refs, `${path}.${index}`, item, types);

      return moved === null && item !== null ? [] : [moved];
    });
  }
  if (typeof value !== "object" || value === null) return value;

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, KEY_FIELDS.has(key) ? item : remapped(refs, `${path}.${key}`, item, BUILD_TYPES[key])]),
  );
}

/** The command without any answer of its build parts. */
function withoutAnswers(command: CreateCharacterDto): CreateCharacterDto {
  const strip = <T>(part: T): T =>
    part && typeof part === "object"
      ? (Object.fromEntries(Object.entries(part).filter(([key]) => !ANSWER_KEYS.has(key))) as T)
      : part;

  return CreateCharacterSchema.parse({
    ...command,
    species: strip(command.species),
    background: strip(command.background),
    classes: command.classes.map(strip),
    feats: command.feats.map(strip),
  });
}

import { z } from "zod";

import {
  assetFieldsOf,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportRefs,
  listOf,
  textOf,
} from "#src/modules/import-export/index";
import { StorylineBaseSchema } from "#src/modules/storylines/domain/dto/BaseStorylineDto";
import { CreateStorylineSchema } from "#src/modules/storylines/domain/dto/CreateStorylineDto";
import { CreateStorylineSectionSchema } from "#src/modules/storylines/domain/dto/CreateStorylineSectionDto";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";
import type { CreateStorylineSectionUseCase } from "#src/modules/storylines/useCase/CreateStorylineSectionUseCase";
import type { CreateStorylineUseCase } from "#src/modules/storylines/useCase/CreateStorylineUseCase";
import type { UpdateStorylineSectionUseCase } from "#src/modules/storylines/useCase/UpdateStorylineSectionUseCase";
import type { UpdateStorylineUseCase } from "#src/modules/storylines/useCase/UpdateStorylineUseCase";

const SECTIONS = "storyline-sections";
const PLAYLIST = ["PLAYLIST"] as const;
const SOUND = ["SOUND"] as const;
const REPUTATION_SUBJECTS = ["FACTION", "NPC", "LOCATION"] as const;

/** How a condition or effect names a scene: a row of this file or of the scenes' file. */
type SectionRef = (path: string, rowId: unknown) => string | null;

/**
 * A condition with every id remapped; a test naming what isn't found is left out, a group left
 * empty (or a negation of nothing) goes with it.
 */
function conditionOf(value: unknown, refs: ImportRefs, section: SectionRef, path: string): unknown {
  if (typeof value !== "object" || value === null) return null;
  const condition = value as Record<string, unknown>;

  switch (condition.type) {
    case "ALL":
    case "ANY": {
      const conditions = listOf(condition.conditions)
        .map((item, index) => conditionOf(item, refs, section, `${path}.conditions.${index}`))
        .filter((item) => item !== null);

      return conditions.length > 0 ? { ...condition, conditions } : null;
    }
    case "NOT": {
      const inner = conditionOf(condition.condition, refs, section, `${path}.condition`);

      return inner ? { ...condition, condition: inner } : null;
    }
    case "OUTCOME":
    case "SECTION_PLAYED": {
      const sectionId = section(`${path}.sectionId`, condition.sectionId);

      return sectionId ? { ...condition, sectionId } : null;
    }
    case "FLAG": {
      const flagId = refs.rowIn("flags", `${path}.flagId`, condition.flagId);

      return flagId ? { ...condition, flagId } : null;
    }
    case "QUEST_STATE": {
      const questAssetId = refs.asset(`${path}.questAssetId`, condition.questAssetId, ["QUEST"]);

      return questAssetId ? { ...condition, questAssetId } : null;
    }
    case "REPUTATION_TIER": {
      const subjectAssetId = refs.asset(`${path}.subjectAssetId`, condition.subjectAssetId, REPUTATION_SUBJECTS);

      return subjectAssetId ? { ...condition, subjectAssetId } : null;
    }
    default:
      return condition;
  }
}

/** Steps with the place, person and encounter they name (or none, when not found). */
function stepsOf(value: unknown, refs: ImportRefs, path: string) {
  return listOf(value).map((step, index) => ({
    ...step,
    locationAssetId: refs.asset(`${path}.${index}.locationAssetId`, step.locationAssetId, ["LOCATION"]),
    npcAssetId: refs.asset(`${path}.${index}.npcAssetId`, step.npcAssetId, ["NPC"]),
    encounterAssetId: refs.asset(`${path}.${index}.encounterAssetId`, step.encounterAssetId, ["ENCOUNTER"]),
  }));
}

/** Effects whose flag, quest, subject or item is found; the others are left out. */
function effectsOf(value: unknown, refs: ImportRefs) {
  return listOf(value).flatMap((effect, index) => {
    const path = `effects.${index}`;

    switch (effect.type) {
      case "FLAG": {
        const flagId = refs.rowIn("flags", `${path}.flagId`, effect.flagId);

        return flagId ? [{ ...effect, flagId }] : [];
      }
      case "QUEST_STATE": {
        const questAssetId = refs.asset(`${path}.questAssetId`, effect.questAssetId, ["QUEST"]);

        return questAssetId ? [{ ...effect, questAssetId }] : [];
      }
      case "REPUTATION": {
        const subjectAssetId = refs.asset(`${path}.subjectAssetId`, effect.subjectAssetId, REPUTATION_SUBJECTS);

        return subjectAssetId ? [{ ...effect, subjectAssetId }] : [];
      }
      case "ITEM": {
        const itemAssetId = refs.asset(`${path}.itemAssetId`, effect.itemAssetId, ["ITEM"]);

        return itemAssetId ? [{ ...effect, itemAssetId }] : [];
      }
      default:
        return [effect];
    }
  });
}

/** A storyline with its ways once the scenes they join are there. */
const StorylineImportSchema = CreateStorylineSchema.extend({ connections: StorylineBaseSchema.shape.connections.default([]) });

/** A scene with its storyline (a row of `storylines.json`). */
const SectionImportSchema = z.object({ storylineId: z.uuid(), section: CreateStorylineSectionSchema });

/**
 * Storylines of `storylines.json` and their scenes of `storyline-sections.json`, only as part of a
 * whole campaign (after the story flags, quests, persons and places they name). A storyline comes
 * first without ways; once its scenes are there it is written again with them.
 */
export function registerStorylineImport(
  importExport: ImportExportModuleDependencies,
  service: StorylinesService,
  useCases: {
    create: CreateStorylineUseCase;
    update: UpdateStorylineUseCase;
    createSection: CreateStorylineSectionUseCase;
    updateSection: UpdateStorylineSectionUseCase;
  },
): void {
  const { repository } = service;

  importExport.imports.registerType({
    module: "storylines",
    file: "storylines",
    assetType: "STORYLINE",
    schema: StorylineImportSchema,
    campaignOnly: true,
    example: { asset: { title: "Das Schweigen der Glocken", status: "ACTIVE" }, tags: [], structure: "BRANCHING", acts: [], routes: [], connections: [] },
    toCommand: (record: ImportRecord, refs: ImportRefs) => {
      const section: SectionRef = (path, rowId) => refs.rowIn(SECTIONS, path, rowId);

      return {
        ...assetFieldsOf(record),
        structure: record.structure ?? undefined,
        state: record.state ?? undefined,
        description: textOf(record.description),
        gmNotes: record.gmNotes ?? undefined,
        acts: record.acts ?? undefined,
        routes: record.routes ?? undefined,
        playlistAssetId: refs.asset("playlistAssetId", record.playlistAssetId, PLAYLIST),
        connections: listOf(record.connections).flatMap((connection, index) => {
          const fromSectionId = section(`connections.${index}.fromSectionId`, connection.fromSectionId);
          const toSectionId = section(`connections.${index}.toSectionId`, connection.toSectionId);

          if (!fromSectionId || !toSectionId) return [];
          return [
            {
              ...connection,
              fromSectionId,
              toSectionId,
              condition: connection.condition ? conditionOf(connection.condition, refs, section, `connections.${index}.condition`) : null,
            },
          ];
        }),
      };
    },
    async create(writer, command) {
      // The ways follow once their scenes exist (the entry is written again then).
      const storyline: Omit<typeof command, "connections"> & { connections?: unknown } = { ...command };

      delete storyline.connections;
      const created = await useCases.create.execute(writer.context, { campaignId: writer.campaignId, command: storyline });

      return { assetId: created.assetId, id: created.id };
    },
    async update(writer, assetId, command) {
      const found = (await repository.findStorylinesByAssetIds(writer.db, [assetId])).get(assetId);

      if (!found) return;
      const fields: Partial<typeof command> = { ...command };

      delete fields.status;

      await useCases.update.execute(writer.context, {
        campaignId: writer.campaignId,
        storylineId: found.storyline.id,
        command: { ...fields, expectedVersion: found.storyline.version, expectedAssetVersion: found.asset.version },
      });
    },
    rowIdsOf: (db, assetIds) => repository.findStorylineIdsByAssetIds(db, assetIds),
  });

  importExport.imports.registerType({
    module: "storylines",
    file: SECTIONS,
    assetType: "STORYLINE_SECTION",
    schema: SectionImportSchema,
    campaignOnly: true,
    recordSchema: z.strictObject({ ...CreateStorylineSectionSchema.shape, storylineId: z.uuid() }),
    example: { asset: { title: "Ankunft im Hafen", status: "ACTIVE" }, tags: [], storylineId: "00000000-0000-4000-8000-000000000000", kind: "START" },
    toCommand: (record: ImportRecord, refs: ImportRefs) => {
      const section: SectionRef = (path, rowId) => refs.row(path, rowId);

      return {
        storylineId: refs.rowIn("storylines", "storylineId", record.storylineId),
        section: {
          ...assetFieldsOf(record),
          actKey: record.actKey ?? undefined,
          kind: record.kind ?? undefined,
          endKind: record.endKind ?? undefined,
          locationAssetId: refs.asset("locationAssetId", record.locationAssetId, ["LOCATION"]),
          description: textOf(record.description),
          readAloud: textOf(record.readAloud),
          gmNotes: record.gmNotes ?? undefined,
          epilogue: record.epilogue ?? undefined,
          outcomes: record.outcomes ?? undefined,
          steps: stepsOf(record.steps, refs, "steps"),
          effects: effectsOf(record.effects, refs),
          variants: listOf(record.variants).map((variant, index) => ({
            ...variant,
            condition: variant.condition ? conditionOf(variant.condition, refs, section, `variants.${index}.condition`) : null,
            steps: Array.isArray(variant.steps) ? stepsOf(variant.steps, refs, `variants.${index}.steps`) : null,
          })),
          entryCondition: record.entryCondition ? conditionOf(record.entryCondition, refs, section, "entryCondition") : null,
          repeatable: record.repeatable ?? undefined,
          nextStorylineAssetId: refs.asset("nextStorylineAssetId", record.nextStorylineAssetId, ["STORYLINE"]),
          playlistAssetId: refs.asset("playlistAssetId", record.playlistAssetId, PLAYLIST),
          ambienceAssetIds: refs.assets("ambienceAssetIds", record.ambienceAssetIds, SOUND),
        },
      };
    },
    async create(writer, command) {
      const created = await useCases.createSection.execute(writer.context, {
        campaignId: writer.campaignId,
        command: { ...command.section, storylineId: command.storylineId },
      });

      return { assetId: created.assetId, id: created.id };
    },
    async update(writer, assetId, command) {
      const found = (await repository.findSectionsByAssetIds(writer.db, [assetId])).get(assetId);

      if (!found) return;
      const fields: Partial<typeof command.section> = { ...command.section };

      delete fields.status;

      await useCases.updateSection.execute(writer.context, {
        campaignId: writer.campaignId,
        storylineId: found.section.storylineId,
        sectionId: found.section.id,
        command: { ...fields, expectedVersion: found.section.version, expectedAssetVersion: found.asset.version },
      });
    },
    rowIdsOf: async (db, assetIds) =>
      new Map([...(await repository.findSectionIdsByAssetIds(db, assetIds))].map(([assetId, found]) => [assetId, found.id])),
  });
}

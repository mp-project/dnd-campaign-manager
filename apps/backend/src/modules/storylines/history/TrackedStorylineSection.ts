import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import {
  sectionKindIssues,
  StorylineSectionBaseSchema,
} from "#src/modules/storylines/domain/dto/BaseStorylineSectionDto";
import { storylineSections } from "#src/modules/storylines/domain/entities/StorylinesTable";
import type { StorylineSectionRow } from "#src/modules/storylines/domain/repository/StorylinesRepository";

export const STORYLINE_SECTION_ENTITY_TYPE = "storylineSection";

type TrackedStorylineSectionDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a scene whose asset or storyline is archived. */
  assertChangeable(row: StorylineSectionRow, db: AppDatabase, current: StorylineSectionRow | null): Promise<void>;
};

/**
 * History rules of scenes, under the scene's own asset: GMs and editors change them, so only they
 * read the history. The storyline is set once. Kind, end kind, epilogue and outcomes must fit
 * together; whether the act exists and no connection, condition or effect names a removed outcome is
 * checked at the end of every action (`StorylinesService.verifyGraph`).
 */
export function createTrackedStorylineSection(deps: TrackedStorylineSectionDeps) {
  return defineTrackedEntity({
    type: STORYLINE_SECTION_ENTITY_TYPE,
    table: storylineSections,
    baseSchema: StorylineSectionBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<StorylineSectionRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      actKey: field.value(),
      kind: field.value(),
      endKind: field.value(),
      locationAssetId: field.value(),
      // Long texts and lists, so fewer versions are kept.
      description: field.value({ history: "low" }),
      readAloud: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      epilogue: field.value({ history: "low" }),
      outcomes: field.value({ history: "low" }),
      steps: field.value({ history: "low" }),
      effects: field.value({ history: "low" }),
      variants: field.value({ history: "low" }),
      entryCondition: field.value({ history: "low" }),
      repeatable: field.value(),
      nextStorylineAssetId: field.value(),
      playlistAssetId: field.value(),
      ambienceAssetIds: field.value(),
      // Changes with the storyline's archiving and restoring, in the same action.
      archivedWithStoryline: field.value(),
      // Set once when the scene is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
      storylineId: field.ignore(),
    },
    validate: (next) => {
      const issues = sectionKindIssues({
        kind: next.kind,
        endKind: next.endKind,
        epilogue: next.epilogue,
        outcomes: Array.isArray(next.outcomes) ? next.outcomes : [],
        entryCondition: next.entryCondition,
        repeatable: next.repeatable,
        nextStorylineAssetId: next.nextStorylineAssetId,
      });

      if (issues.length > 0) {
        throw new ValidationError("The scene is invalid", issues);
      }
    },
    guard: async (next, current, db) => {
      await deps.assertChangeable(next, db, current);
    },
  });
}

export type TrackedStorylineSection = ReturnType<typeof createTrackedStorylineSection>;

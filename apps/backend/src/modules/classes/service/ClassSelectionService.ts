import type { PublicService } from "#core/app/publicService";
import type { ContentAccess } from "#src/modules/assets/index";
import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { warnFallback } from "#core/log/warnFallback";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ClassAnswers,
  type ClassProgressionPart,
  checkAnswers,
  type DueGrant,
  type GrantedProficiency,
  grantsDueAt,
  proficienciesOf,
  type ProgressionIssue,
  trackValuesAt,
} from "#src/modules/classes/domain/ClassProgression";
import type { ClassDefinition } from "#src/modules/classes/domain/dto/ClassDefinitionDto";
import type { ClassWithAsset } from "#src/modules/classes/domain/repository/ClassesRepository";
import { parseClassDefinition } from "#src/modules/classes/history/TrackedClass";
import type { ClassesService } from "#src/modules/classes/service/ClassesService";
import {
  type ActorSnapshot,
  type FeatureInstance,
  type FeaturesService,
  type ResponseResolvedFeatureDto,
  toResolvedFeatureResponse,
} from "#src/modules/features/index";

/** A class assignment of a character as the character modules store it. */
type ClassAssignmentInput = ClassAnswers & {
  level: number;
  /** The first class of a character takes the starting class's proficiencies. */
  isStarting: boolean;
  proficiencyChoices: Readonly<Record<string, readonly string[]>>;
};

/** The subclass of the assignment, as its module reads it: its part of the progression and casting. */
export type SubclassPart = ClassProgressionPart & {
  assetId: string;
  selectionLevel: number;
  answers: ClassAnswers;
  spellcasting: SpellcastingSource | null;
};

/** What casting a class or subclass gives at its level, for the character's spellcasting. */
type SpellcastingSource = {
  castingType: string;
  spellcastingAbility: string | null;
  unlockLevel: number | null;
  preparationMode: string;
  spellListAssetId: string | null;
  multiclassNumerator: number | null;
  multiclassDenominator: number | null;
  multiclassRounding: "UP" | "DOWN" | "NONE" | null;
  levels: readonly {
    level: number;
    cantripsKnown: number | null;
    spellsKnown: number | null;
    preparedSpells: number | null;
    spellSlots: readonly number[];
    pactSlots: number | null;
    pactSlotLevel: number | null;
  }[];
};

type ResolvedClassFeature = {
  source: "CLASS" | "SUBCLASS";
  sourceAssetId: string;
  grantKey: string;
  level: number;
  featureAssetId: string;
  operation: "GRANT" | "UPGRADE" | "REPLACE";
  /** What an upgrade or replacement is of; null for a plain grant. */
  targetFeatureAssetId: string | null;
  status: "APPLIED" | "REPLACED" | "UNAVAILABLE";
  resolved: ResponseResolvedFeatureDto | null;
};

type ResolvedClassAssignment = {
  classAssetId: string;
  level: number;
  hitDie: string;
  firstLevelHitPoints: number;
  fixedHitPointsPerLevel: number;
  proficiencies: GrantedProficiency[];
  tracks: Record<string, unknown>;
  features: ResolvedClassFeature[];
  /** The casting of the class and of the subclass, with the row of their level. */
  spellcasting: { source: "CLASS" | "SUBCLASS"; sourceAssetId: string; profile: SpellcastingSource; classLevel: number }[];
  issues: ProgressionIssue[];
};

/**
 * Resolves a character's class at its level, with its subclass when the character has one: the
 * features granted up to the level (with their parameters and choices bound), the proficiencies,
 * the values of the class's tracks, the casting, and what is still to choose. Reads never fail on
 * stored answers that no longer fit: they become `issues`, so a character stays readable after its
 * class changed. Checking answers against the campaign (an asset answer must be readable and of an
 * allowed type) is the caller's, on writes.
 */
export class ClassSelectionService {
  constructor(
    private readonly classes: PublicService<ClassesService>,
    private readonly features: PublicService<FeaturesService>,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  definitionOf(found: ClassWithAsset): ClassDefinition {
    return parseClassDefinition(found.characterClass);
  }

  async resolveAssignment(
    found: ClassWithAsset,
    input: {
      access: ContentAccess;
      assignment: ClassAssignmentInput;
      subclass: SubclassPart | null;
      actor: ActorSnapshot;
      pathPrefix: (string | number)[];
      db: AppDatabase;
      collect?: ((instance: FeatureInstance) => void) | undefined;
    },
  ): Promise<ResolvedClassAssignment> {
    const { assignment, subclass, pathPrefix } = input;
    const row = found.characterClass;
    const definition = this.definitionOf(found);
    const level = Math.min(Math.max(assignment.level, 1), row.maximumLevel);
    const issues: ProgressionIssue[] = [];

    if (assignment.level > row.maximumLevel) {
      issues.push({ path: [...pathPrefix, "level"], code: "LEVEL_TOO_HIGH", message: `The class has no level above ${row.maximumLevel}` });
    }

    const actor: ActorSnapshot = { ...input.actor, classLevel: level, sourceLevel: level };
    const classAnswers = checkAnswers(definition, level, assignment, pathPrefix);
    const proficiencies = proficienciesOf(definition.proficiencies, assignment.isStarting, assignment.proficiencyChoices, pathPrefix);
    issues.push(...classAnswers.issues, ...proficiencies.issues);

    const due: (DueGrant & { source: "CLASS" | "SUBCLASS"; sourceAssetId: string })[] = grantsDueAt(
      definition,
      level,
      assignment,
      actor,
    ).map((grant) => ({ ...grant, source: "CLASS", sourceAssetId: found.asset.id }));

    if (subclass) {
      const subclassPath = [...pathPrefix, "subclass"];
      const subclassAnswers = checkAnswers(subclass, level, subclass.answers, subclassPath);
      issues.push(...subclassAnswers.issues);

      if (level < subclass.selectionLevel) {
        issues.push({ path: subclassPath, code: "CLASS_LEVEL_TOO_LOW", message: `The subclass is chosen at class level ${subclass.selectionLevel}` });
      } else {
        due.push(
          ...grantsDueAt(subclass, level, subclass.answers, actor).map((grant) => ({
            ...grant,
            source: "SUBCLASS" as const,
            sourceAssetId: subclass.assetId,
          })),
        );
      }
    }

    const features = await this.resolveGrants(due, input, actor);
    const tracks = { ...trackValuesAt(definition.progressionTracks, level), ...(subclass ? trackValuesAt(subclass.progressionTracks, level) : {}) };
    const spellcasting: ResolvedClassAssignment["spellcasting"] = [];

    if (definition.spellcasting && definition.spellcasting.castingType !== "NONE") {
      spellcasting.push({ source: "CLASS", sourceAssetId: found.asset.id, profile: definition.spellcasting, classLevel: level });
    }

    if (subclass?.spellcasting && level >= (subclass.spellcasting.unlockLevel ?? subclass.selectionLevel)) {
      spellcasting.push({ source: "SUBCLASS", sourceAssetId: subclass.assetId, profile: subclass.spellcasting, classLevel: level });
    }

    return {
      classAssetId: found.asset.id,
      level,
      hitDie: row.hitDie,
      firstLevelHitPoints: row.firstLevelHitPoints,
      fixedHitPointsPerLevel: row.fixedHitPointsPerLevel,
      proficiencies: proficiencies.granted,
      tracks,
      features: features.resolved,
      spellcasting,
      issues: [...issues, ...features.issues],
    };
  }

  /**
   * Resolves the due grants: a replacement takes the place of the grant of its target (which is
   * then `REPLACED`), an upgrade applies beside it; a feature that no longer exists is
   * `UNAVAILABLE`, one whose stored answers no longer fit it is left out with an issue. Replacements
   * resolve first, so a target stays applied when its replacement can't be resolved.
   */
  private async resolveGrants(
    due: readonly (DueGrant & { source: "CLASS" | "SUBCLASS"; sourceAssetId: string })[],
    input: {
      access: ContentAccess;
      pathPrefix: (string | number)[];
      db: AppDatabase;
      collect?: ((instance: FeatureInstance) => void) | undefined;
    },
    actor: ActorSnapshot,
  ): Promise<{ resolved: ResolvedClassFeature[]; issues: ProgressionIssue[] }> {
    const replaced = new Set<string>();
    const rows = await this.features.findByAssetIds(input.db, due.map((item) => item.grant.featureAssetId));
    const issues: ProgressionIssue[] = [];
    const resolvedAt = new Map<number, ResolvedClassFeature>();
    const isReplacement = (item: (typeof due)[number]) => item.grant.grantOperation === "REPLACE";
    const order = [...due.entries()].sort(([, a], [, b]) => Number(isReplacement(b)) - Number(isReplacement(a)));

    for (const [index, item] of order) {
      const base = {
        source: item.source,
        sourceAssetId: item.sourceAssetId,
        grantKey: item.grant.key,
        level: item.level,
        featureAssetId: item.grant.featureAssetId,
        operation: item.grant.grantOperation,
        targetFeatureAssetId: item.grant.grantOperation === "GRANT" ? null : item.grant.targetFeatureAssetId,
      };
      const resolved = { push: (feature: ResolvedClassFeature) => resolvedAt.set(index, feature) };
      const row = rows.get(item.grant.featureAssetId);

      if (!row) {
        resolved.push({ ...base, status: "UNAVAILABLE", resolved: null });
        continue;
      }

      if (item.grant.grantOperation !== "REPLACE" && replaced.has(item.grant.featureAssetId)) {
        resolved.push({ ...base, status: "REPLACED", resolved: null });
        continue;
      }

      try {
        const graph = await this.features.resolveFeature(row, {
          access: input.access,
          // Characters are made step by step: a feature choice not answered yet is open.
          bindings: { parameters: item.parameters, choices: item.choices, openChoices: true },
          actor,
          db: input.db,
        });
        input.collect?.({ found: row, resolved: graph });
        resolved.push({ ...base, status: "APPLIED", resolved: toResolvedFeatureResponse(row, input.access.viewer.rulesetId, graph) });
        if (isReplacement(item) && item.grant.targetFeatureAssetId !== null) replaced.add(item.grant.targetFeatureAssetId);
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error;
        // Stored answers that no longer fit the feature (it changed since): the character stays
        // readable, the feature is named as needing new answers.
        warnFallback(error, "character feature resolution skipped", { featureAssetId: item.grant.featureAssetId });
        issues.push({
          path: [...input.pathPrefix, "featureChoices", item.grant.key],
          code: "FEATURE_ANSWERS",
          message: "The answers no longer fit the feature",
        });
        resolved.push({ ...base, status: "UNAVAILABLE", resolved: null });
      }
    }

    return { resolved: due.map((_, index) => resolvedAt.get(index) as ResolvedClassFeature), issues };
  }

  /** Checks a newly named class can be chosen in the campaign (active, readable); for writes. */
  async requireSelectable(access: ContentAccess, classId: string): Promise<ClassWithAsset> {
    return this.classes.requireSelectableClass(access, classId);
  }

  /** The asset answers among `answers` the campaign may use and of an allowed type; for writes. */
  async invalidAssetAnswers(
    access: ContentAccess,
    answers: readonly { choiceKey: string; assetId: string; assetTypes: readonly string[] }[],
    db: AppDatabase,
  ): Promise<{ choiceKey: string; assetId: string }[]> {
    if (answers.length === 0) return [];
    const uuid = /^[0-9a-f-]{36}$/i;
    const found = await this.assets.findMany(
      answers.map((answer) => answer.assetId).filter((id) => uuid.test(id)),
      db,
    );
    const readable = await access.readableIds("CATALOG", [...found.values()], db);

    return answers.filter((answer) => {
      const asset = found.get(answer.assetId);
      return !asset || !readable.has(asset.id) || !answer.assetTypes.includes(asset.assetType);
    });
  }
}

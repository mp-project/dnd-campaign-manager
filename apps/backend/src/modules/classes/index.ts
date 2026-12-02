export {
  CLASSES_MODULE_DEPENDENCIES,
  classesModule,
  type ClassesModuleDependencies,
} from "#src/modules/classes/Setup";
export { classes } from "#src/modules/classes/domain/entities/ClassesTable";
export type { ClassWithAsset } from "#src/modules/classes/domain/repository/ClassesRepository";
export {
  CHOICE_ASSET_TYPES,
  ClassChoiceSchema,
  ClassChoiceViewSchema,
  type ClassDefinition,
  type FeatureGrant,
  FeatureGrantSchema,
  PREPARATION_MODES,
  ProgressionTrackSchema,
  RITUAL_MODES,
  ROUNDING_MODES,
  SpellcastingLevelSchema,
} from "#src/modules/classes/domain/dto/ClassDefinitionDto";
export {
  boundAssetIds,
  type DefinitionIssue,
  stripHiddenGrants,
} from "#src/modules/classes/domain/ClassDefinition";
export { CLASS_MAX_LEVEL } from "#src/modules/classes/domain/entities/ClassesTable";
export { parseClassDefinition } from "#src/modules/classes/history/TrackedClass";
export { expectedAssetVersionDto } from "#src/modules/classes/domain/dto/UpdateClassDto";
export { ClassesService } from "#src/modules/classes/service/ClassesService";

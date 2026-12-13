export {
  FEATURES_MODULE_DEPENDENCIES,
  featuresModule,
  type FeaturesModuleDependencies,
} from "#src/modules/features/Setup";
export type {
  ActorSnapshot,
  ResolvedFeatureGraph,
} from "#src/modules/features/domain/FeatureResolver";
export { abilityModifier } from "#src/modules/features/domain/FeatureResolver";
export { FEATURE_PROPERTIES, type FeatureInstance, FeaturesService } from "#src/modules/features/service/FeaturesService";
export {
  checkTypedValue,
  DieValueSchema,
  DistanceValueSchema,
  featureKeyDto,
} from "#src/modules/features/domain/dto/FeatureDefinitionDto";
export { ABILITIES, CONTEXT_VALUE_KEYS, raisesAbilityScore, usesClassLevel } from "#src/modules/features/domain/FeatureDefinition";
export { ActorSnapshotSchema } from "#src/modules/features/domain/dto/RequestFeatureDto";
export {
  ResolvedPayloadSchema,
  ResponseResolvedFeatureSchema,
  type ResponseResolvedFeatureDto,
  toResolvedFeatureResponse,
} from "#src/modules/features/domain/dto/ResponseFeatureDto";

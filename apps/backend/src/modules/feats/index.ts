export {
  FEATS_MODULE_DEPENDENCIES,
  featsModule,
  type FeatsModuleDependencies,
} from "#src/modules/feats/Setup";
export { FEAT_CATEGORIES, featCategoryEnum } from "#src/modules/feats/domain/entities/FeatsTable";
export type { FeatWithAsset } from "#src/modules/feats/domain/repository/FeatsRepository";
export { featCategoryProperty, FeatsService } from "#src/modules/feats/service/FeatsService";
export { readFeatDefinition } from "#src/modules/feats/history/TrackedFeat";

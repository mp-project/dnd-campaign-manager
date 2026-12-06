/** Kinds of features, as the API names them (`featureType`). */
export const FEATURE_TYPES = ["PASSIVE", "ACTIVE", "REACTION", "RESOURCE", "RULE"] as const;
export type FeatureType = (typeof FEATURE_TYPES)[number];

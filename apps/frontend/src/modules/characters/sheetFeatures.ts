import type { FeatureListItem } from "@/modules/features/api";

import type { FullCharacter } from "./api";

type CharacterFeature = FullCharacter["computed"]["features"][number];
type Resource = FullCharacter["state"]["resources"][number];

export type SheetFeature = {
  key: string;
  assetId: string;
  source: CharacterFeature["source"];
  sourceAssetId: string;
  level: number | null;
  /** The feature as the viewer may read it; null when it isn't released to them. */
  feature: FeatureListItem | null;
  /** What it uses up, with what is left. */
  resources: Resource[];
};

const SOURCE_ORDER: readonly CharacterFeature["source"][] = ["CLASS", "SUBCLASS", "SPECIES", "BACKGROUND", "FEAT", "ITEM"];
const USED_TYPES: readonly FeatureListItem["featureType"][] = ["ACTIVE", "REACTION", "RESOURCE"];

/**
 * The character's features in two groups: what its player uses (actions, reactions, anything with
 * a resource) and what always applies. In each by source, the class first, then by level.
 */
export function sheetFeatures(character: FullCharacter, listed: readonly FeatureListItem[]): { active: SheetFeature[]; passive: SheetFeature[] } {
  const byAsset = new Map(listed.map((feature) => [feature.assetId, feature]));
  const rows = character.computed.features
    .filter((entry) => entry.status === "APPLIED")
    .map((entry) => ({
      key: `${entry.sourceAssetId}-${entry.grantKey}-${entry.featureAssetId}`,
      assetId: entry.featureAssetId,
      source: entry.source,
      sourceAssetId: entry.sourceAssetId,
      level: entry.level,
      feature: byAsset.get(entry.featureAssetId) ?? null,
      resources: character.state.resources.filter((resource) => resource.id.startsWith(`${entry.featureAssetId}:`)),
    }))
    .sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) || (a.level ?? 0) - (b.level ?? 0));
  const isUsed = (row: SheetFeature) => row.resources.length > 0 || (!!row.feature && USED_TYPES.includes(row.feature.featureType));
  return { active: rows.filter(isUsed), passive: rows.filter((row) => !isUsed(row)) };
}

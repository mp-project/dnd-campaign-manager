import type { BadgeTone } from "@/components/base/types";

import type { FeatCategory } from "./api";

/** Every category in the order they are offered; labels in `feats.categories.<CODE>`. */
export const FEAT_CATEGORIES = ["ORIGIN", "GENERAL", "FIGHTING_STYLE", "EPIC_BOON"] as const satisfies readonly FeatCategory[];

/** Badge tone per category. */
export const FEAT_CATEGORY_TONE: Record<FeatCategory, BadgeTone> = {
  ORIGIN: "green",
  GENERAL: "blue",
  FIGHTING_STYLE: "rose",
  EPIC_BOON: "gold",
};

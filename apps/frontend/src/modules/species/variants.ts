/**
 * Who sees a variant: global ones every player, custom ones once their species is released and
 * the variant goes with it (`releasedToPlayers`; false = "Nur SL"). Deactivated (archived) variants
 * nobody chooses anew; players never get them.
 */
export function variantVisibility(
  species: { view: string; scope?: string; releasedToPlayers?: boolean },
  variant: { view: string; scope?: string; releasedToPlayers?: boolean },
): "all" | "gm" {
  const speciesShown = species.view === "FULL" && (species.scope === "SYSTEM" || !!species.releasedToPlayers);
  return variant.view === "FULL" && (variant.scope === "SYSTEM" || (speciesShown && !!variant.releasedToPlayers)) ? "all" : "gm";
}

/**
 * Who sees a variant: every player once its species is released and the variant goes with it (`releasedToPlayers`; false = "Nur SL"). Deactivated (archived) variants
 * nobody chooses anew; players never get them.
 */
export function variantVisibility(
  species: { view: string; releasedToPlayers?: boolean },
  variant: { view: string; releasedToPlayers?: boolean },
): "all" | "gm" {
  return species.view === "FULL" && !!species.releasedToPlayers && variant.view === "FULL" && !!variant.releasedToPlayers ? "all" : "gm";
}

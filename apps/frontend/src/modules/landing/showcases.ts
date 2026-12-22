/**
 * The moving stages of the start page, shared with the feature pages. They load only near the
 * screen (own chunks, `LazyShowcase`); `height` is their rendered height (measured at 375 and
 * 1280 px), so the skeleton before them holds the same room.
 */
export const SHOWCASES = {
  storylineTour: { load: () => import("./components/StorylineTour.vue"), height: { base: "37.5rem", md: "44.5rem" } },
  characterSheet: { load: () => import("./components/CharacterSheetShowcase.vue"), height: { base: "37.5rem", md: "46.5rem" } },
  inventory: { load: () => import("./components/InventoryShowcase.vue"), height: { base: "38rem", md: "48.75rem" } },
  marketplace: { load: () => import("./components/MarketplaceFan.vue"), height: { base: "24rem", md: "24rem" } },
} as const;

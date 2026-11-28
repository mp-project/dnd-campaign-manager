import { defineAsyncComponent } from "vue";

import { defineFrontendModule } from "@/core/modules";

/**
 * The general search: a magnifier in the top bars and the palette (⌘K / Ctrl+K, "/") over pages
 * and actions, own campaigns and the people of shared campaigns. Domain searches (the dashboard's)
 * stay on their pages.
 */
export const searchModule = defineFrontendModule({
  name: "search",
  // Loaded with the shells of the signed-in areas, never on the public pages.
  shell: {
    header: defineAsyncComponent(() => import("./components/SearchButton.vue")),
    surface: defineAsyncComponent(() => import("./components/SearchPalette.vue")),
  },
});

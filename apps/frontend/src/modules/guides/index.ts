import type { RouteComponent } from "vue-router";

import { localizedRoutes } from "@/core/i18n/localizedRoutes";
import { defineFrontendModule } from "@/core/modules";
import { PUBLIC_PAGES } from "@/core/seo/publicPages";

/** A route of this module at the addresses its `PUBLIC_PAGES` entry names. */
function page(name: string, component: () => Promise<{ default: RouteComponent }>) {
  const listed = PUBLIC_PAGES.find((entry) => entry.name === name);
  if (!listed) throw new Error(`${name} is not in PUBLIC_PAGES`);
  return localizedRoutes({ path: listed.path, paths: listed.paths, name, component });
}

/**
 * Public guide pages (`/werkzeuge`, `/en/tools`): free tools for DMs and players (encounter, XP,
 * point buy, dice, names) that compute in the browser only, with a copy of the rules they need
 * (`tools/rules.ts`), so they never ask the API and are prerendered with example values.
 */
export const guidesModule = defineFrontendModule({
  name: "guides",
  routes: {
    bare: [
      ...page("guides", () => import("./views/ToolsHubView.vue")),
      ...page("guides-encounter", () => import("./views/EncounterToolView.vue")),
      ...page("guides-xp", () => import("./views/XpToolView.vue")),
      ...page("guides-point-buy", () => import("./views/PointBuyToolView.vue")),
      ...page("guides-dice", () => import("./views/DiceToolView.vue")),
      ...page("guides-names", () => import("./views/NameToolView.vue")),
    ],
  },
  nav: [{ id: "tools", area: "public", label: "common.publicNav.tools", icon: "ui-compass", route: "guides", order: 5 }],
});

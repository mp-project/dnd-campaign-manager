import { DEFAULT_LOCALE } from "@dnd/i18n";
import type { NavigationGuardWithThis, RouteComponent } from "vue-router";

import { localizedRoutes } from "@/core/i18n/localizedRoutes";
import { defineFrontendModule } from "@/core/modules";
import { PUBLIC_PAGES } from "@/core/seo/publicPages";

import { loadArticle } from "./articles/articles";
import { ARTICLES } from "./articles/catalog";
import { TEMPLATES } from "./templates/catalog";

/** A route of this module at the addresses its `PUBLIC_PAGES` entry names. */
function page(name: string, component: () => Promise<{ default: RouteComponent }>, props?: Record<string, string>, beforeEnter?: NavigationGuardWithThis<undefined>) {
  const listed = PUBLIC_PAGES.find((entry) => entry.name === name);
  if (!listed) throw new Error(`${name} is not in PUBLIC_PAGES`);
  return localizedRoutes({ path: listed.path, paths: listed.paths, name, component, ...(props ? { props } : {}), ...(beforeEnter ? { beforeEnter } : {}) });
}

/**
 * Public guide pages (`/werkzeuge`, `/en/tools`): free tools for DMs and players (encounter, XP,
 * point buy, dice, names) that compute in the browser only, with a copy of the rules they need
 * (`tools/rules.ts`), so they never ask the API and are prerendered with example values. Beside them the templates (`/vorlagen`,
 * `/en/templates`): sheets as PDF, made by the build (`scripts/template-pdfs.ts`), and the guides for
 * game masters (`/anleitungen`, `/en/guides`), whose texts load with their page (`articles/`).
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
      ...page("guides-templates", () => import("./views/TemplatesHubView.vue")),
      ...TEMPLATES.flatMap(({ id, route }) => page(route, () => import("./views/TemplateView.vue"), { template: id })),
      ...page("guides-articles", () => import("./views/ArticlesHubView.vue")),
      ...ARTICLES.flatMap(({ id, route }) =>
        page(route, () => import("./views/ArticleView.vue"), { article: id }, async (to) => {
          await loadArticle(id, to.meta.locale ?? DEFAULT_LOCALE);
        }),
      ),
    ],
  },
  nav: [{ id: "tools", area: "public", label: "common.publicNav.tools", icon: "ui-compass", route: "guides", order: 5 }],
});

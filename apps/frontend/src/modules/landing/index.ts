import type { RouteComponent } from "vue-router";

import { defineFrontendModule } from "@/core/modules";
import { localizedRoutes } from "@/core/i18n/localizedRoutes";
import { PUBLIC_PAGES } from "@/core/seo/publicPages";

import { FEATURE_PAGES } from "./featurePages";

/** A route of this module at the addresses its `PUBLIC_PAGES` entry names. */
function page(name: string, component: () => Promise<{ default: RouteComponent }>, props?: Record<string, string>) {
  const listed = PUBLIC_PAGES.find((entry) => entry.name === name);
  if (!listed) throw new Error(`${name} is not in PUBLIC_PAGES`);
  return localizedRoutes({ path: listed.path, paths: listed.paths, name, component, ...(props ? { props } : {}) });
}

/**
 * Public start page, one address per language (`/` German, `/en` English): what the app is for,
 * who it serves, its main features and the way to the demo (`VITE_DEMO_URL`) and to the
 * registration, the frequently asked questions (`/faq`, `/en/faq`) and the roadmap (`/roadmap`,
 * `/en/roadmap`), both in the public navigation, and the feature pages (`/funktionen`,
 * `/en/features`, one page per feature, `featurePages.ts`), first in the public navigation. Open
 * to everybody; the app itself starts at `/dashboard`.
 */
export const landingModule = defineFrontendModule({
  name: "landing",
  routes: {
    bare: [
      ...localizedRoutes({ path: "", name: "landing", component: () => import("./views/LandingView.vue") }),
      ...localizedRoutes({ path: "faq", name: "landing-faq", component: () => import("./views/FaqView.vue") }),
      ...localizedRoutes({ path: "roadmap", name: "landing-roadmap", component: () => import("./views/RoadmapView.vue") }),
      ...page("landing-features", () => import("./views/FeaturesHubView.vue")),
      ...FEATURE_PAGES.flatMap(({ id, route }) => page(route, () => import("./views/FeaturePageView.vue"), { feature: id })),
    ],
  },
  nav: [
    { id: "features", area: "public", label: "common.publicNav.features", icon: "ui-sparkle", route: "landing-features", order: 1 },
    { id: "faq", area: "public", label: "common.publicNav.faq", icon: "orig-info", route: "landing-faq", order: 10 },
    { id: "roadmap", area: "public", label: "common.publicNav.roadmap", icon: "ui-map", route: "landing-roadmap", order: 20 },
  ],
});

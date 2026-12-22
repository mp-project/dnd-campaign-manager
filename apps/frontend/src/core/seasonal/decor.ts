import { type Component, defineAsyncComponent } from "vue";

import type { Season } from "@/core/seasonal/season";

/**
 * The places of the site that can carry seasonal decoration (`hero` a dark page head, `heroLight`
 * a bright one). Each host positions itself
 * (`relative`) and names its place with `SeasonalDecor`; what shows there is the season's.
 */
export type DecorSpot = "hero" | "heroLight" | "brand" | "topbar" | "siteHeader" | "dashboard";

type Decor = { component: Component; props?: Record<string, unknown> };

const snowfall = defineAsyncComponent(() => import("./winter/FallingSnow.vue"));
const lights = defineAsyncComponent(() => import("./winter/LightGarland.vue"));
const lanterns = defineAsyncComponent(() => import("./winter/LanternGarland.vue"));
const holly = defineAsyncComponent(() => import("./winter/HollySprig.vue"));

/** Each season's decoration per place; a place it leaves out stays plain. Loaded only while shown. */
export const SEASON_DECOR: Record<Season, Partial<Record<DecorSpot, Decor>>> = {
  winter: {
    hero: { component: snowfall, props: { flakes: 9 } },
    heroLight: { component: snowfall, props: { flakes: 7, tone: "frost" } },
    dashboard: { component: snowfall, props: { flakes: 3, tone: "frost" } },
    topbar: { component: lights },
    siteHeader: { component: lanterns },
    brand: { component: holly },
  },
};

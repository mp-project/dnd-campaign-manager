import { defineAsyncComponent } from "vue";

import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { findCatalogFeatureOfAsset } from "./api";

/**
 * Features: what species, feats, backgrounds, classes and items grant. No page of their own yet
 * (the compendium list comes with classes); a referenced feature opens as its dialog over what is
 * open, and `FeatureGrantRow` is the shared building block of the editors that grant features.
 */
export const featuresModule = defineFrontendModule({
  name: "features",
  content: [
    {
      id: "features",
      assetType: "FEATURE",
      label: "features.nav.features",
      icon: "nav-regelwerk",
      routes: {},
      view: defineContentView({
        resource: "features",
        find: findCatalogFeatureOfAsset,
        body: defineAsyncComponent(() => import("./components/FeatureContent.vue")),
        idProp: "featureId",
        width: "600px",
      }),
    },
  ],
});

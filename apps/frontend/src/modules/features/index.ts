import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineContentView } from "@/core/content/contentPeek";
import { defineFrontendModule } from "@/core/modules";

import { findCatalogFeatureOfAsset } from "./api";

/**
 * Features: what species, feats, backgrounds, classes and items grant. No page of their own yet
 * (the compendium list comes with classes); a referenced feature opens as its dialog over what is
 * open, and `FeatureGrantRow` is the shared building block of the editors that grant features.
 * "Bearbeiten" in that view opens the full editor over whatever is open (`FeatureEditorHost`).
 */
export const featuresModule = defineFrontendModule({
  name: "features",
  shell: { surface: defineAsyncComponent(() => import("./components/FeatureEditorHost.vue")) },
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
  realtime: [
    {
      // A feature changed; the message names none, because what players see depends on releases.
      resource: "features",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "features") }) : undefined,
    },
  ],
});

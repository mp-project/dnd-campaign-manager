import { globalKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

/**
 * The marketplace (`/marktplatz`): packages of content or whole campaigns others made, shown once
 * the reviewers approved them. A package's page (`/marktplatz/:package`) adopts it: a content
 * package into a campaign the viewer leads or edits (the campaign's import drawer checks it), a
 * campaign package as a new campaign. Realtime `marketplace` (the author's own packages) reloads it.
 */
export const marketplaceModule = defineFrontendModule({
  name: "marketplace",
  routes: {
    account: [
      {
        path: "marktplatz",
        name: "marketplace",
        component: () => import("./views/MarketplaceView.vue"),
        meta: { nav: "marketplace" },
        children: [{ path: ":package", name: "marketplace-package", component: () => import("./views/PackageView.vue") }],
      },
    ],
  },
  nav: [{ id: "marketplace", area: "account", label: "marketplace.nav", icon: "nav-marketplace", route: "marketplace", order: 15 }],
  search: [
    {
      id: "marketplace",
      kind: "page",
      label: "marketplace.search.page",
      keywords: "marketplace.search.keywords",
      icon: "nav-marketplace",
      route: "marketplace",
      area: "account",
    },
  ],
  realtime: [
    {
      resource: "marketplace",
      invalidate: (_message, queryClient) => queryClient.invalidateQueries({ queryKey: globalKey("marketplace") }),
    },
  ],
});

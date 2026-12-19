import type { QueryClient } from "@tanstack/vue-query";
import { defineAsyncComponent } from "vue";

import { globalKey, meKey } from "@/core/api/queryClient";
import type { LetterSubject } from "@/core/letters";
import { defineFrontendModule } from "@/core/modules";

import { ownPackagesQuery } from "./queries";

const packageLetter = defineAsyncComponent(() => import("./components/PackageLetter.vue"));
const packageLetterPicture = defineAsyncComponent(() => import("./components/PackageLetterPicture.vue"));

/** The letter tells a decision the cached packages don't know yet: loads them again before it shows. */
async function preparePackages(_letter: LetterSubject, queryClient: QueryClient): Promise<unknown> {
  await queryClient.invalidateQueries({ queryKey: ownPackagesQuery.queryKey });
  return queryClient.fetchQuery(ownPackagesQuery);
}

/**
 * The marketplace (`/marktplatz`): packages of content or whole campaigns others made, shown once
 * the reviewers approved them. A package's page (`/marktplatz/:package`) adopts it: a content
 * package into a campaign the viewer leads or edits (the campaign's import drawer checks it), a
 * campaign package as a new campaign. „Meine Pakete“ (`/marktplatz/meine`) lists the account's
 * packages; publishing is a drawer over it (`…/veroeffentlichen`), also reached from a campaign's
 * list menus and settings › Daten. „Meine Bibliothek“ (`/bibliothek`) holds the account's private
 * packages: saved through the same drawer (`…/speichern`), opened and taken over through the same
 * dialog (`…/:package`). Realtime `marketplace` (the author's own packages) reloads it.
 */
export const marketplaceModule = defineFrontendModule({
  name: "marketplace",
  shell: { surface: defineAsyncComponent(() => import("./components/LibraryCopyHost.vue")) },
  letters: ["MARKETPLACE_APPROVED", "MARKETPLACE_REJECTED", "MARKETPLACE_LOCKED"].map((kind) => ({
    kind,
    prepare: preparePackages,
    component: packageLetter,
    picture: packageLetterPicture,
  })),
  routes: {
    account: [
      {
        path: "marktplatz",
        name: "marketplace",
        component: () => import("./views/MarketplaceView.vue"),
        meta: { nav: "marketplace" },
        children: [{ path: ":package", name: "marketplace-package", component: () => import("./views/PackageView.vue") }],
      },
      // The own packages moved into the library; older links and letters lead there.
      { path: "marktplatz/meine", redirect: (to) => ({ path: "/bibliothek", query: to.query }) },
      { path: "marktplatz/meine/veroeffentlichen", redirect: (to) => ({ name: "marketplace-publish", query: to.query }) },
      {
        path: "bibliothek",
        name: "library",
        component: () => import("./views/LibraryView.vue"),
        meta: { nav: "library" },
        children: [
          { path: "speichern", name: "library-save", component: () => import("./views/PublishPackageView.vue") },
          { path: "veroeffentlichen", name: "marketplace-publish", component: () => import("./views/PublishPackageView.vue") },
          { path: ":package", name: "library-entry", component: () => import("./views/PackageView.vue"), props: { back: "library" } },
        ],
      },
    ],
  },
  nav: [
    { id: "marketplace", area: "account", label: "marketplace.nav", icon: "nav-marketplace", route: "marketplace", order: 15 },
    { id: "library", area: "account", label: "marketplace.library.nav", icon: "nav-bibliothek", route: "library", order: 16 },
  ],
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
    {
      id: "library",
      kind: "page",
      label: "marketplace.library.search.page",
      keywords: "marketplace.library.search.keywords",
      icon: "nav-bibliothek",
      route: "library",
      area: "account",
    },
  ],
  realtime: [
    {
      resource: "marketplace",
      invalidate: async (_message, queryClient) => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: globalKey("marketplace") }),
          queryClient.invalidateQueries({ queryKey: meKey("marketplace") }),
        ]);
      },
    },
  ],
});

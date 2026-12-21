import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises } from "@vue/test-utils";
import { vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";

import { buildRoutes } from "@/app/router";
import { meQuery } from "@/core/auth/session";
import { defineFrontendModule } from "@/core/modules";
import { authModule } from "@/modules/auth";
import { contactModule } from "@/modules/contact";
import { landingModule } from "@/modules/landing";
import LandingView from "@/modules/landing/views/LandingView.vue";
import { legalModule } from "@/modules/legal";
import { guidesModule } from "@/modules/guides";

import { mountWithApp } from "../../helpers/mount";

/** The landing page with the public modules, shared by the landing test files. */
const pages = defineFrontendModule({
  name: "pages",
  routes: { account: [{ path: "dashboard", name: "dashboard", component: { render: () => null } }] },
});

export function landingRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: buildRoutes([landingModule, authModule, legalModule, guidesModule, contactModule, pages]),
  });
}

export async function open(options: { url?: string; locale?: string; signedIn?: boolean } = {}) {
  const router = landingRouter();
  await router.push(options.url ?? "/");
  const queryClient = new QueryClient();
  if (options.signedIn) queryClient.setQueryData(meQuery.queryKey, { id: "u1" } as never);
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const { wrapper } = await mountWithApp(LandingView, {
    router,
    locale: options.locale ?? "de",
    global: { plugins: [[VueQueryPlugin, { queryClient }]] },
  });
  await flushPromises();
  // The showcases load as their own chunks (`LazyShowcase`; jsdom has no IntersectionObserver, so at once).
  await vi.waitFor(
    () => {
      if (wrapper.find(".skeleton").exists()) throw new Error("showcases still loading");
    },
    { timeout: 5000 },
  );
  await flushPromises();
  return { wrapper, router, fetchSpy };
}

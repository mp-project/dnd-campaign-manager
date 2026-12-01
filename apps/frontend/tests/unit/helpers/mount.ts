import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { mount, type ComponentMountingOptions } from "@vue/test-utils";
import { createPinia, type Pinia } from "pinia";
import type { Component } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { frontendModules, letterKindsOf, navItemsOf } from "@/app/modules";
import { installLetterKinds } from "@/core/letters";
import { type AppI18n, createAppI18n, setLocale } from "@/core/i18n";
import { NAV_ITEMS } from "@/core/navigation/navigation";
import { SEARCH_ENTRIES, searchEntriesOf } from "@/core/search/entries";

// Like `main.ts`: the letters of every module are known.
installLetterKinds(letterKindsOf(frontendModules));

const i18nByLocale = new Map<string, Promise<AppI18n>>();

/** One loaded i18n per language for all tests (loading the message files once). */
function i18nFor(locale: string): Promise<AppI18n> {
  let i18n = i18nByLocale.get(locale);
  if (!i18n) {
    i18n = (async () => {
      const instance = createAppI18n();
      await setLocale(instance, locale);
      return instance;
    })();
    i18nByLocale.set(locale, i18n);
  }
  return i18n;
}

export function testRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:path(.*)*", component: { render: () => null } }],
  });
}

/**
 * Mounts a component the way the app runs it: German messages (or `locale`), a router (a
 * catch-all one, or `router` with real routes) and a query client (an empty one, unless the test
 * passes its own `VueQueryPlugin`), a fresh Pinia (unless the test passes one) and the navigation
 * entries of all modules, like `main.ts`.
 * Attached to the document, so teleported content (menus, dialogs) can be found in `document.body`.
 */
export async function mountWithApp<C extends Component>(
  component: C,
  options: ComponentMountingOptions<C> & { locale?: string; router?: Router } = {},
) {
  const { locale = "de", global, router = testRouter(), ...rest } = options;
  const i18n = await i18nFor(locale);
  const plugins = global?.plugins ?? [];
  const ownQueryClient = plugins.some((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) === VueQueryPlugin);
  const queryPlugin = ownQueryClient ? [] : [[VueQueryPlugin, { queryClient: new QueryClient() }]];
  const ownPinia = plugins.some((plugin) => typeof plugin === "object" && plugin !== null && "_s" in (plugin as Pinia));
  const piniaPlugin = ownPinia ? [] : [createPinia()];
  const wrapper = mount(component, {
    attachTo: document.body,
    ...rest,
    global: {
      ...global,
      plugins: [i18n, router, ...queryPlugin, ...piniaPlugin, ...plugins],
      provide: {
        [NAV_ITEMS as symbol]: navItemsOf(frontendModules),
        [SEARCH_ENTRIES as symbol]: searchEntriesOf(frontendModules),
        ...global?.provide,
      },
    },
  } as ComponentMountingOptions<C>);
  return { wrapper, router };
}

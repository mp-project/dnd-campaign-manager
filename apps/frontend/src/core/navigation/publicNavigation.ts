import { DEFAULT_LOCALE, type Locale, matchLocale } from "@dnd/i18n";
import { useQuery } from "@tanstack/vue-query";
import { computed, inject } from "vue";
import { type RouteLocationRaw, useRoute } from "vue-router";

import { meQuery } from "@/core/auth/session";
import { useSignUpLink } from "@/core/auth/signUpLink";
import { SIGN_UP_MODE } from "@/core/auth/signUpMode";
import { demoUrl } from "@/core/demo";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { localizedRouteName } from "@/core/i18n/localizedRoutes";
import type { NavItem } from "@/core/modules";

import { NAV_ITEMS, type NavLink } from "./navigation";

/**
 * Navigation of the public pages (start page, FAQ, roadmap, contact, legal pages, sign-in): the
 * modules' entries of the area `public` as links, plus the two actions on the right, the demo and
 * the sign-in or pre-registration (`SIGN_UP_MODE`; the app for a profile this tab already knows),
 * and the pages' call to an account. Header, phone menu and the pages read it from here. Like those pages it asks the API nothing.
 */

/** A button of the public pages: where it leads, its label and its tracking detail. */
type PublicAction = { to: RouteLocationRaw; label: string; track: string };

/** A link of the public navigation; `active` marks the page shown (in any language). */
export type PublicNavLink = NavLink & { active: boolean };

type Translate = (key: MessageKey) => string;
type PublicItem = Extract<NavItem, { area: "public" }>;

function publicLinks(items: readonly NavItem[], t: Translate, locale: Locale, current: string | undefined): PublicNavLink[] {
  return items
    .filter((item): item is PublicItem => item.area === "public")
    .sort((a, b) => a.order - b.order)
    .map((item) => ({
      id: item.id,
      label: t(item.label),
      icon: item.icon,
      to: { name: localizedRouteName(item.route, locale) },
      active: item.route === current,
    }));
}

export function usePublicNavigation() {
  const items = inject(NAV_ITEMS, []);
  const route = useRoute();
  const { t, locale } = useAppI18n();
  // Only what this tab already knows: public pages never ask the API.
  const me = useQuery({ ...meQuery, enabled: false });
  const signedIn = computed(() => !!me.data.value);
  const language = computed(() => matchLocale(String(locale.value)) ?? DEFAULT_LOCALE);
  const signUp = useSignUpLink();
  const toApp = (): PublicAction => ({ to: "/dashboard", label: t("common.publicNav.toApp"), track: "app" });
  const current = computed(() => route.meta.localizedName ?? (typeof route.name === "string" ? route.name : undefined));

  return {
    links: computed(() => publicLinks(items, t, language.value, current.value)),
    /** The demo's address; null hides it. */
    demo: demoUrl(),
    signedIn,
    /**
     * The action of header and phone menu: the app for a profile already loaded in this tab, else
     * the sign-in while sign-up is open (it links the registration) or the pre-registration.
     * `track` is the tracking detail.
     */
    primary: computed<PublicAction>(() => {
      if (signedIn.value) return toApp();
      if (SIGN_UP_MODE === "open") return { to: { name: "auth-login" }, label: t("common.publicNav.signIn"), track: "signIn" };
      return { to: signUp.value.to, label: signUp.value.label, track: signUp.value.mode };
    }),
    /** The call to action of the pages: the app for a known profile, else the way to an account. */
    call: computed<PublicAction>(() =>
      signedIn.value ? toApp() : { to: signUp.value.to, label: signUp.value.label, track: signUp.value.mode },
    ),
  };
}

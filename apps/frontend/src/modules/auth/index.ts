import type { RouteRecordRedirectOption } from "vue-router";

import { SIGN_UP_MODE } from "@/core/auth/signUpMode";
import { localizedRoutes } from "@/core/i18n/localizedRoutes";
import { defineFrontendModule } from "@/core/modules";

/** Earlier sign-in addresses (links in old mails, bookmarks) lead to the sign-in. */
const toLogin: RouteRecordRedirectOption = (to) => ({ name: "auth-login", query: to.query });

/**
 * Sign-in pages without navigation, all through Clerk: sign in (`/login`), register (`/registrieren`;
 * with the waitlist on (`SIGN_UP_MODE`) only with Clerk's invitation) and the waitlist
 * (`/warteliste`, the pre-registration, in every language; leads to the registration while sign-up
 * is open). Clerk's own steps (codes, second factor, SSO callback) live under the first two paths,
 * so they take any rest. Signing out lives in the user menu, account security in the profile.
 */
export const authModule = defineFrontendModule({
  name: "auth",
  routes: {
    bare: [
      { path: "login/:step(.*)*", name: "auth-login", component: () => import("./views/LoginView.vue") },
      { path: "registrieren/:step(.*)*", name: "auth-register", component: () => import("./views/RegisterView.vue") },
      ...localizedRoutes(
        SIGN_UP_MODE === "waitlist"
          ? { path: "warteliste", name: "auth-waitlist", component: () => import("./views/WaitlistView.vue") }
          : { path: "warteliste", name: "auth-waitlist", redirect: { name: "auth-register" } },
      ),
      { path: "aktivierung", redirect: toLogin },
      { path: "passwort-vergessen", redirect: toLogin },
      { path: "passwort-zuruecksetzen", redirect: toLogin },
      { path: "auth", redirect: toLogin },
      { path: "auth/login", redirect: toLogin },
      { path: "auth/register", redirect: (to) => ({ name: "auth-register", query: to.query }) },
      { path: "auth/callback", redirect: toLogin },
      { path: "auth/reset-password", redirect: toLogin },
    ],
  },
});

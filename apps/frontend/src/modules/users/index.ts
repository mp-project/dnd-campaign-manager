import { defineAsyncComponent } from "vue";

import { defineFrontendModule } from "@/core/modules";

/**
 * The own account (`/konto/:tab`): profile and settings, sign-in and security (Clerk's account
 * view with devices and sessions), appearance (text size, collapsed sidebar) and notifications
 * (mail and push per kind, push on this device) and the plan (`subscriptions`). Reached through the
 * user menu. In the test phase the first sign-in shows a note on it (`BetaNoticeDialog`).
 */
export const usersModule = defineFrontendModule({
  name: "users",
  routes: {
    account: [
      {
        path: "konto",
        component: () => import("./views/AccountView.vue"),
        children: [
          { path: "", redirect: { name: "account-profile" } },
          { path: "profil", name: "account-profile", component: () => import("./views/ProfileTab.vue") },
          { path: "anmeldung/:step(.*)*", name: "account-security", component: () => import("./views/SecurityTab.vue") },
          { path: "darstellung", name: "account-appearance", component: () => import("./views/AppearanceTab.vue") },
          { path: "benachrichtigungen", name: "account-notifications", component: () => import("./views/NotificationsTab.vue") },
          // The plan is the subscriptions module's page, shown as a tab of the account.
          { path: "abo", name: "account-subscription", component: () => import("@/modules/subscriptions/views/SubscriptionTab.vue") },
        ],
      },
    ],
  },
  shell: { surface: defineAsyncComponent(() => import("./components/BetaNoticeDialog.vue")) },
  letters: [{ kind: "ADMIN_MESSAGE", component: defineAsyncComponent(() => import("./components/TermsAgreementLetter.vue")) }],
  search: [
    { id: "account-profile", kind: "page", label: "users.search.profile", keywords: "users.search.profileKeywords", icon: "nav-benutzer", route: "account-profile", area: "account" },
    { id: "account-security", kind: "page", label: "users.search.security", keywords: "users.search.securityKeywords", icon: "ui-key", route: "account-security", area: "account" },
    { id: "account-appearance", kind: "page", label: "users.search.appearance", keywords: "users.search.appearanceKeywords", icon: "ui-text-size", route: "account-appearance", area: "account" },
    { id: "account-notifications", kind: "page", label: "users.search.notifications", keywords: "users.search.notificationsKeywords", icon: "aktion-benachrichtigungen", route: "account-notifications", area: "account" },
  ],
});

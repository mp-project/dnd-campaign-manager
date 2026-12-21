import "@fontsource-variable/cinzel/index.css";
import "@fontsource-variable/literata/opsz.css";
import "@fontsource-variable/literata/opsz-italic.css";
import "./styles/main.css";

import { VueQueryPlugin } from "@tanstack/vue-query";
import { createPinia } from "pinia";
import { createApp } from "vue";

import App from "./App.vue";
import { watchCampaignAccess } from "./app/campaignAccess";
import { handleSessionExpired, installGuards } from "./app/guards";
import { frontendModules, letterKindsOf, navItemsOf, realtimeHandlersOf } from "./app/modules";
import { installLetterKinds } from "./core/letters";
import { installLocaleRoutes } from "./app/localeRoutes";
import { applyProfileSettings } from "./app/profileSettings";
import { watchPushDevice } from "./app/pushDevice";
import { saveSidebarPreference } from "./app/sidebarPreference";
import { router } from "./app/router";
import { onSessionExpired } from "./core/api/client";
import { resetSessionCache } from "./core/api/queryClient";
import { installClerk, onClerkSessionChange } from "./core/auth/clerk";
import { forgetRecentMentions } from "./core/content/recentMentions";
import { startConsent } from "./core/consent/consent";
import { createAppI18n, devLocaleOverride, initialLocale, setLocale } from "./core/i18n";
import { createAppQueryClient } from "./core/api/queryClient";
import { forgetRecentLog, installRecentLog, noteRecent } from "./core/log/recentLog";
import { installErrorHandlers } from "./core/log/errorHandlers";
import { installMotion } from "./core/motion/effects";
import { installReducedMotion } from "./core/motion/reducedMotion";
import { startRealtime } from "./core/realtime/connection";
import { startSeason } from "./core/seasonal/season";
import { installAppHead } from "./core/seo/appHead";
import { useShellStore } from "./core/ui/shell";
import { CAMPAIGN_FEATURES, campaignFeaturesOf } from "./core/campaign/campaignFeatures";
import { NAV_ITEMS } from "./core/navigation/navigation";
import { SEARCH_CONTENT_KINDS, SEARCH_ENTRIES, searchContentKindsOf, searchEntriesOf } from "./core/search/entries";
import { SHELL_PARTS, shellPartsOf } from "./core/ui/shellParts";
import { installAnalytics } from "./core/telemetry/analytics";
import { installFaro } from "./core/telemetry/faro";
import { installPostHog } from "./core/telemetry/posthog";
import { installSentry } from "./core/telemetry/sentry";
import { forgetSupportEdits } from "./core/campaign/supportEdit";

installRecentLog();

const app = createApp(App);
const queryClient = createAppQueryClient();
const i18n = createAppI18n();

installErrorHandlers(app, router);
router.afterEach((to) => noteRecent("info", "Seite", to.matched.at(-1)?.path ?? to.path));
installSentry(queryClient);
installReducedMotion();
onSessionExpired(() => handleSessionExpired(router, queryClient));
// Clerk loads only on the sign-in pages and in the app; a new or ended session clears the cache
// and what the last account left in this browser.
installClerk(app, router, () => i18n.global.locale.value);
onClerkSessionChange((sessionId) => {
  // Signed in (or as somebody else, also from another tab): open pages load again for this
  // session. Signed out: app pages go to the sign-in, nothing of the account stays.
  if (sessionId) resetSessionCache(queryClient);
  else {
    forgetSupportEdits();
    handleSessionExpired(router, queryClient);
  }
  forgetRecentMentions();
  forgetRecentLog();
});

installGuards(router, queryClient);
installAppHead(router);
watchCampaignAccess(router, queryClient);
// Live updates once a page of the app is open; Socket.IO loads only then.
startRealtime({ router, queryClient, handlers: realtimeHandlersOf(frontendModules) });
installFaro(router, queryClient);
const postHog = installPostHog(queryClient);
installAnalytics(router, postHog ? [postHog] : []);

const pinia = createPinia();
app.use(pinia);
const shell = useShellStore(pinia);
saveSidebarPreference(shell, queryClient);
app.use(router);
app.provide(NAV_ITEMS, navItemsOf(frontendModules));
app.provide(CAMPAIGN_FEATURES, campaignFeaturesOf(frontendModules));
app.provide(SHELL_PARTS, shellPartsOf(frontendModules));
app.provide(SEARCH_ENTRIES, searchEntriesOf(frontendModules));
app.provide(SEARCH_CONTENT_KINDS, searchContentKindsOf(frontendModules));
installLetterKinds(letterKindsOf(frontendModules));
app.use(VueQueryPlugin, { queryClient });
app.use(i18n);

// Mount once the language is loaded, so the first paint is already translated.
const override = devLocaleOverride();
const startLocale = setLocale(i18n, override ?? initialLocale(), { remember: !override });
applyProfileSettings(queryClient, i18n, {
  keepLocale: override !== null,
  after: startLocale,
  setNavCollapsed: (collapsed) => shell.setNavCollapsed(collapsed),
});
watchPushDevice(queryClient);
installLocaleRoutes(router, i18n, { keepLocale: override !== null, after: startLocale });
void startLocale.finally(() => {
  app.mount("#app");
  installMotion();
  startSeason(queryClient);
  // After the first paint, in the page's language; Faro and Google Analytics start once statistics
  // are allowed.
  startConsent(i18n.global.locale.value);
});


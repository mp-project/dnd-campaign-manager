import { defineFrontendModule } from "@/core/modules";

/**
 * The own plan (`/konto/abo`, a tab of the account page in `users`): plan, usage and the plans
 * compared, with every value from the API (the catalog lives in the backend). Only the account
 * itself sees its plan. Changing plans comes with payments.
 */
export const subscriptionsModule = defineFrontendModule({
  name: "subscriptions",
  routes: {},
  search: [
    {
      id: "account-subscription",
      kind: "page",
      label: "subscriptions.search.subscription",
      keywords: "subscriptions.search.subscriptionKeywords",
      icon: "ui-credit-card",
      route: "account-subscription",
      area: "account",
    },
  ],
});

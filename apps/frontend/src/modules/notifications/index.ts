import { defineAsyncComponent } from "vue";

import { defineFrontendModule } from "@/core/modules";

import { meKey } from "@/core/api/queryClient";

import type { Letter } from "./api";
import { lettersQuery, unreadLettersQuery } from "./queries";
import { prepareLetters } from "./ready";

/**
 * Letters (in-app notifications): the inbox button in the top bars, the stack of current letters
 * on the work surface with the letter dialog, and the inbox (`/konto/postfach`). New, read,
 * archived and deleted letters arrive over the realtime channel (`notifications`).
 */
export const notificationsModule = defineFrontendModule({
  name: "notifications",
  routes: {
    account: [
      { path: "konto/postfach", name: "inbox", component: () => import("./views/InboxView.vue"), meta: { nav: "inbox" } },
      { path: "konto/postfach/archiv", name: "inbox-archive", component: () => import("./views/InboxView.vue"), meta: { nav: "inbox" } },
    ],
  },
  nav: [{ id: "inbox", area: "account", label: "notifications.nav.inbox", icon: "ui-mail", route: "inbox", order: 20 }],
  realtime: [
    {
      // New or changed letters: the lists first, then what the new ones are about, and only then
      // the number on the inbox button, so nothing announces a letter that can't show yet.
      resource: "notifications",
      invalidate: async (_message, queryClient) => {
        await Promise.all([
          queryClient.refetchQueries({ queryKey: lettersQuery("current").queryKey }),
          queryClient.invalidateQueries({ queryKey: meKey("notifications", "archive") }),
        ]);
        const pages = queryClient.getQueryData(lettersQuery("current").queryKey)?.pages ?? [];
        await prepareLetters(pages.flatMap((page): Letter[] => page.data), queryClient);
        await queryClient.invalidateQueries({ queryKey: unreadLettersQuery.queryKey });
      },
    },
  ],
  // Loaded with the shells of the signed-in areas, never on the public pages.
  shell: {
    header: defineAsyncComponent(() => import("./components/InboxButton.vue")),
    surface: defineAsyncComponent(() => import("./components/LetterStack.vue")),
  },
});

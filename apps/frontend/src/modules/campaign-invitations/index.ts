import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { myCampaignsQuery } from "@/core/campaign/campaign";

import { myInvitationsQuery } from "./queries";
import { defineFrontendModule } from "@/core/modules";

/**
 * Invitations to campaigns: the second tab of the sharing page (`…/freigaben/einladungen`, game
 * master) with inviting in the editor drawer (`…/neu`), accepting from the email's link
 * (`/invitations/accept#token=…`, the address the backend sends) and the account's own
 * invitations on the dashboard (`MyInvitationsCard`) and in their letters (`InvitationLetter`).
 */
export const campaignInvitationsModule = defineFrontendModule({
  name: "campaign-invitations",
  routes: {
    campaign: [
      {
        path: "freigaben/einladungen",
        name: "campaign-invitations",
        component: () => import("./views/InvitationsView.vue"),
        meta: { nav: "campaign-sharing" },
        children: [
          {
            path: "neu",
            name: "campaign-invitation-new",
            component: () => import("./views/InviteView.vue"),
          },
        ],
      },
    ],
    bare: [
      {
        path: "invitations/accept",
        name: "invitation-accept",
        component: () => import("./views/AcceptInvitationView.vue"),
      },
    ],
  },
  search: [
    {
      id: "campaign-invite",
      kind: "action",
      label: "campaign-invitations.search.invite",
      keywords: "campaign-invitations.search.inviteKeywords",
      icon: "ui-mail",
      route: "campaign-overview-invite",
      area: "campaign",
      permission: "campaignInvitations.create",
    },
  ],
  letters: [
    {
      kind: "CAMPAIGN_INVITATION",
      // The letter shows once the own invitations (and memberships) are loaded after it arrived,
      // so it never says "no longer open" about an invitation the list doesn't know yet: both are
      // marked stale (refetched at once where shown, so the dashboard card gets the fresh list too),
      // then read; a fetch already running is shared. One request each for all letters at once.
      prepare: async (_letter, queryClient) => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: myInvitationsQuery.queryKey }),
          queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
        ]);

        return Promise.all([queryClient.fetchQuery(myInvitationsQuery), queryClient.fetchQuery(myCampaignsQuery)]);
      },
      component: defineAsyncComponent(() => import("./components/InvitationLetter.vue")),
      picture: defineAsyncComponent(() => import("./components/InvitationLetterPicture.vue")),
      answer: defineAsyncComponent(() => import("./components/InvitationLetterAnswer.vue")),
    },
  ],
  realtime: [
    {
      // Somebody joined: the invitation they accepted (and their others) left the pending list.
      resource: "campaign-memberships",
      invalidate: (message, queryClient) =>
        message.campaignId ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "invitations") }) : undefined,
    },

  ],
});

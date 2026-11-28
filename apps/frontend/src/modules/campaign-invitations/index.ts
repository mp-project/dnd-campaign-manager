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
      // so it never says "no longer open" about an invitation the list doesn't know yet. One request
      // for all letters at once; the dashboard card gets the fresh list too.
      prepare: (_letter, queryClient) =>
        Promise.all([
          queryClient.fetchQuery({ ...myInvitationsQuery, staleTime: 0 }),
          queryClient.fetchQuery({ ...myCampaignsQuery, staleTime: 0 }),
        ]),
      component: defineAsyncComponent(() => import("./components/InvitationLetter.vue")),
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

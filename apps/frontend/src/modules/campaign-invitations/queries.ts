import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey, globalKey, meKey } from "@/core/api/queryClient";

import { listInvitations, listMyInvitations, previewInvitation } from "./api";

/** The campaign's pending invitations (game master). */
export function invitationsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "invitations"),
    queryFn: () => listInvitations(campaignId),
    ...cachePolicy("list"),
  });
}

/** The signed-in account's own pending invitations (dashboard). */
export const myInvitationsQuery = queryOptions({
  queryKey: meKey("invitations"),
  queryFn: listMyInvitations,
  ...cachePolicy("private"),
});

/** The invitation behind an email's token (public preview). The token stays in memory, never in storage. */
export function invitationPreviewQuery(token: string) {
  return queryOptions({
    queryKey: globalKey("invitation-preview", token),
    queryFn: () => previewInvitation(token),
    ...cachePolicy("private"),
  });
}

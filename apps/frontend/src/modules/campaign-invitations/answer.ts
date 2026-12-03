import { type QueryClient, useMutation, useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";
import { useRouter } from "vue-router";

import { campaignHomePath, campaignQuery, myCampaignsQuery } from "@/core/campaign/campaign";

import { acceptMyInvitation, declineMyInvitation } from "./api";
import { isGoneInvitationError, useInvitationErrorText } from "./errors";
import { myInvitationsQuery } from "./queries";

/**
 * After joining (by id or by the email's token): loads the account's campaigns and invitations
 * again and returns where the campaign opens for its role. The one way in after accepting.
 */
export async function joinedCampaignPath(queryClient: QueryClient, campaignId: string): Promise<string> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: myInvitationsQuery.queryKey }),
    queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
  ]);
  return campaignHomePath(await queryClient.fetchQuery(campaignQuery(campaignId)));
}

/**
 * Accepting and declining an own invitation by id (dashboard card, letter): accepting opens the
 * campaign, also for an account that is a member already; an invitation that is gone or used up
 * loads the lists again. `busy` names the invitation being answered, `failure` the translated error.
 */
export function useAnswerInvitation() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const errorText = useInvitationErrorText();
  const acceptMutation = useMutation({ mutationFn: (invitationId: string) => acceptMyInvitation(invitationId) });
  const declineMutation = useMutation({ mutationFn: (invitationId: string) => declineMyInvitation(invitationId) });
  const busy = ref<string | null>(null);
  const failure = ref("");

  async function refresh(): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: myInvitationsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
    ]);
  }

  async function answer(invitationId: string, work: () => Promise<void>): Promise<boolean> {
    busy.value = invitationId;
    failure.value = "";
    try {
      await work();
      return true;
    } catch (error) {
      failure.value = errorText(error);
      if (isGoneInvitationError(error)) await refresh();
      return false;
    } finally {
      busy.value = null;
    }
  }

  /** True once the campaign opens. */
  const accept = (invitationId: string) =>
    answer(invitationId, async () => {
      const { campaignId } = await acceptMutation.mutateAsync(invitationId);
      await router.push(await joinedCampaignPath(queryClient, campaignId));
    });

  /** True once the invitation is declined. */
  const decline = (invitationId: string) =>
    answer(invitationId, async () => {
      await declineMutation.mutateAsync(invitationId);
      await refresh();
    });

  return { busy, failure, accept, decline };
}

import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { membersQuery } from "@/modules/campaign-memberships/queries";

import type { Reader } from "./components/NoteFields.vue";

/**
 * The members of the campaign as readers of a note: everybody (for `@` mentions) and the players a
 * note can be opened to (not the owner, not oneself).
 */
export function useCampaignReaders(campaignId: MaybeRefOrGetter<string | null | undefined>, myId: MaybeRefOrGetter<string | null>) {
  const members = useCampaignQuery(campaignId, membersQuery);
  const memberReaders = computed<Reader[]>(() =>
    (members.data.value?.data ?? []).map((member) => ({ userId: member.userId, displayName: member.displayName })),
  );
  const players = computed<Reader[]>(() =>
    (members.data.value?.data ?? [])
      .filter((member) => member.role === "PLAYER" && !member.isOwner && member.userId !== toValue(myId))
      .map((member) => ({ userId: member.userId, displayName: member.displayName })),
  );

  return { members, memberReaders, players };
}

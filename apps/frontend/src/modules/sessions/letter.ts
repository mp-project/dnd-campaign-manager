import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import { useMe } from "@/core/auth/session";
import { useMyCampaigns } from "@/core/campaign/campaign";
import type { LetterSubject } from "@/core/letters";

import { useSessionActions } from "./actions";
import { canAnswer } from "./model";
import { sessionQuery } from "./queries";

/** The session a letter is about as it is now, its campaign, and whether the reader can still answer. */
export function useLetterSession(letter: () => LetterSubject) {
  const me = useMe();
  const campaigns = useMyCampaigns();
  const campaignId = computed(() => letter().campaignId ?? "");
  const actions = useSessionActions(() => campaignId.value || null);
  const query = useQuery(
    computed(() => ({ ...sessionQuery(campaignId.value, letter().subjectId ?? ""), enabled: !!campaignId.value && !!letter().subjectId })),
  );
  const session = computed(() => query.data.value ?? null);
  const campaign = computed(() => campaigns.data.value?.data.find((entry) => entry.id === campaignId.value) ?? null);
  const answerable = computed(() => !!session.value && canAnswer(session.value, me.data.value?.id ?? null, !!campaign.value?.readOnly));

  return { query, session, campaign, campaignId, answerable, actions };
}

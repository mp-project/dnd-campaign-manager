<script setup lang="ts">
/**
 * `…/ruf/:account`: the dialog of one account over the list. Closing goes back to the list with its
 * filters, so the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import ReputationAccountDialog from "../components/ReputationAccountDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
const writable = computed(() => !campaign.value?.readOnly && can("reputation.change"));
const accountId = computed(() => (typeof route.params.account === "string" ? parseRefSegment(route.params.account)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: "campaign-reputation", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <ReputationAccountDialog
    v-if="campaignId && accountId"
    v-model="open"
    :campaign-id="campaignId"
    :account-id="accountId"
    :writable="writable"
  />
</template>

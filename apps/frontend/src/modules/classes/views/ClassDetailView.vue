<script setup lang="ts">
/**
 * `…/klassen/:class`: the class dialog over the list. Closing goes back to the list with its
 * filters, so a link to a class can be shared and the browser's back button closes it.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCan } from "@/core/permissions/useCan";

import ClassDialog from "../components/ClassDialog.vue";

const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();
const { can } = useCan();
/** Game master and editors open the editor from here, unless the campaign is read-only. */
const editTo = computed(() =>
  route.meta.area === "campaign" && can("classes.update") && !campaign.value?.readOnly
    ? { name: "campaign-classes-edit", params: { campaign: route.params.campaign, class: route.params.class }, query: route.query }
    : undefined,
);
const classId = computed(() => (typeof route.params.class === "string" ? parseRefSegment(route.params.class)?.id : undefined));

const open = computed({
  get: () => true,
  set: (value) => {
    if (!value) void router.push({ name: route.meta.area === "player" ? "player-classes" : "campaign-classes", params: { campaign: route.params.campaign }, query: route.query });
  },
});
</script>

<template>
  <ClassDialog
    v-if="campaignId && classId"
    v-model="open"
    :campaign-id="campaignId"
    :class-id="classId"
    :edit-to="editTo"
  />
</template>

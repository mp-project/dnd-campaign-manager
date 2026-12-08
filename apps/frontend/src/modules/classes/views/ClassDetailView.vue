<script setup lang="ts">
/**
 * `…/klassen/:class`: the class dialog over the list. Closing goes back to the list with its
 * filters, so a link to a class can be shared and the browser's back button closes it.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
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
/** Where the class's subclasses are written, for those who may change them (also for global classes). */
const subclassEditTo = computed(() => {
  if (route.meta.area !== "campaign" || !can("subclasses.update") || campaign.value?.readOnly) return undefined;
  return (subclassId: string | null) =>
    subclassId
      ? { name: "campaign-classes-subclass-edit", params: { campaign: route.params.campaign, class: route.params.class, subclass: toRefSegment(subclassId) }, query: route.query }
      : { name: "campaign-classes-subclass-new", params: { campaign: route.params.campaign, class: route.params.class }, query: route.query };
});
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
    :subclass-edit-to="subclassEditTo"
  />
</template>

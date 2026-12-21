<script setup lang="ts">
/**
 * The picture of the campaign a letter invites to: from the open invitation, for a member from
 * their campaigns; the campaign's sign on navy without one.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { LetterSubject } from "@/core/letters";
import { myCampaignPicturesQuery } from "@/modules/media/queries";

import { myInvitationsQuery } from "../queries";

const props = defineProps<{ letter: LetterSubject; large?: boolean }>();

const invitations = useQuery(myInvitationsQuery);
const pictures = useQuery(myCampaignPicturesQuery);
const url = computed(
  () =>
    invitations.data.value?.data.find((entry) => entry.invitationId === props.letter.subjectId)?.picture?.url ??
    pictures.data.value?.links.get(props.letter.campaignId ?? "")?.url ??
    null,
);
const broken = ref(false);
watch(url, () => {
  broken.value = false;
});
</script>

<template>
  <span class="flex items-center justify-center bg-navy-900 text-gold-light">
    <img
      v-if="url && !broken"
      :src="url"
      alt=""
      class="size-full object-cover"
      @error="broken = true"
    >
    <Icon
      v-else
      name="nav-kampagne"
      :size="large ? 56 : 30"
    />
  </span>
</template>

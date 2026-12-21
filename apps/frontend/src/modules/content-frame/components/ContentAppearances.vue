<script setup lang="ts">
/**
 * "Kommt vor in" of a content's view (dialog, peeks, pinned windows): its factions, quests,
 * encounters and scenes, each as the section of its module. Loads in one request once scrolled
 * into view, with a skeleton in its place until then; content that appears nowhere shows nothing.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import Skeleton from "@/components/base/Skeleton.vue";
import { useSeen } from "@/core/ui/seen";
import InvolvedEncounters from "@/modules/encounters/components/InvolvedEncounters.vue";
import PersonFactions from "@/modules/factions/components/PersonFactions.vue";
import InvolvedQuests from "@/modules/quests/components/InvolvedQuests.vue";
import InvolvedScenes from "@/modules/storylines/components/InvolvedScenes.vue";

import { contentAppearancesQuery } from "../queries";

const props = defineProps<{ campaignId: string; assetId: string }>();

const host = ref<HTMLElement>();
const seen = useSeen(host, () => props.assetId);
const query = useQuery(computed(() => ({ ...contentAppearancesQuery(props.campaignId, props.assetId), enabled: seen.value })));
const found = computed(() => query.data.value);
const nothing = computed(() => query.isError.value || (!!found.value && Object.values(found.value).every((list) => list.length === 0)));
</script>

<template>
  <div
    v-show="!nothing"
    ref="host"
    class="grid gap-6"
  >
    <template v-if="found">
      <PersonFactions :factions="found.factions" />
      <InvolvedQuests
        :quests="found.quests"
        :asset-id="assetId"
      />
      <InvolvedEncounters
        :encounters="found.encounters"
        :asset-id="assetId"
      />
      <InvolvedScenes
        :scenes="found.scenes"
        :asset-id="assetId"
      />
    </template>
    <Skeleton
      v-else
      shape="block"
      height="4rem"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Where a playlist or sound is used ("Kommt vor in"): the scenes, places, encounters and
 * storylines naming it, each by current name with what names it, opening as a peek where it can.
 */
import { computed } from "vue";

import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";

import { musicUsagesQuery } from "../queries";

const props = defineProps<{ campaignId: string; kind: "playlist" | "sound"; id: string }>();

const { t } = useAppI18n();
const opener = useContentOpener();
const usages = useCampaignQuery(
  computed(() => props.campaignId),
  (campaignId) => musicUsagesQuery(campaignId, props.kind, props.id),
);
const rows = computed(() => (usages.data.value?.typedUsages ?? []).filter((usage) => usage.assetId && usage.assetType));
const USAGE_TYPES = [
  "STORYLINE_PLAYLIST",
  "STORYLINE_SECTION_PLAYLIST",
  "STORYLINE_SECTION_AMBIENCE",
  "LOCATION_AMBIENCE",
  "ENCOUNTER_PLAYLIST",
  "ENCOUNTER_SOUND",
];
// i18n-dynamic: audio.usages.types.*
const typeKey = (type: string): MessageKey => (USAGE_TYPES.includes(type) ? (`audio.usages.types.${type}` as MessageKey) : "audio.usages.types.other");

function openOf(usage: { assetId: string | null; assetType: string | null }): (() => void) | null {
  if (!usage.assetId || !usage.assetType) return null;
  const asset = { id: usage.assetId, assetType: usage.assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
}
</script>

<template>
  <InfoNote
    v-if="usages.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(usages.error.value)) }}
  </InfoNote>
  <SkeletonSwitch
    v-else
    :loading="usages.isPending.value"
  >
    <template #skeleton>
      <Skeleton
        shape="block"
        class="h-16"
      />
    </template>
    <p
      v-if="rows.length === 0"
      class="meta"
    >
      {{ kind === "playlist" ? t("audio.usages.nonePlaylist") : t("audio.usages.noneSound") }}
    </p>
    <ul
      v-else
      class="divide-y divide-line border-y border-line"
    >
      <li
        v-for="usage in rows"
        :key="usage.id"
        class="flex flex-wrap items-baseline justify-between gap-x-3 py-2"
      >
        <ReferenceName
          :name="usage.label ?? t('common.reference.unknown')"
          :open="openOf(usage)"
        />
        <span class="meta">{{ t(typeKey(usage.type)) }}</span>
      </li>
    </ul>
  </SkeletonSwitch>
</template>

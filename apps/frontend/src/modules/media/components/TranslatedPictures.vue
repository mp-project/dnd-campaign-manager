<script setup lang="ts">
/**
 * The pictures of content in one of its translations: each picture the original has (cover, map, battle
 * map), with its description in that language or a picture of its own in its place.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import type { ContentLanguage } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";

import type { PictureRole } from "../api";
import { assetMediaQuery } from "../queries";
import CoverPicker from "./CoverPicker.vue";

const props = defineProps<{ campaignId: string; assetId: string; language: ContentLanguage; defaultAlt: string }>();
const ROLES: readonly PictureRole[] = ["COVER", "MAP", "BATTLEMAP"];

// i18n-dynamic: media.roles.*
const { t } = useAppI18n();
const media = useQuery(computed(() => assetMediaQuery(props.campaignId, props.assetId)));
const roles = computed(() =>
  ROLES.filter((role) => media.data.value?.data.some((item) => item.view === "FULL" && item.role === role && item.language === null)),
);
</script>

<template>
  <section
    v-for="role in roles"
    :key="role"
    class="flex flex-col gap-4"
  >
    <h3 class="border-b border-line pb-1 font-semibold text-ink">
      {{ t(`media.roles.${role}` as "media.roles.COVER") }}
    </h3>
    <CoverPicker
      :campaign-id="campaignId"
      :asset-id="assetId"
      :role="role"
      :language="language"
      :default-alt="defaultAlt"
    />
  </section>
</template>

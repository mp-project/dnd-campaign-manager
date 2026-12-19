<script setup lang="ts">
/**
 * The globe beside a list's search: switches the language the campaign's content is shown in, for
 * the signed-in person only (`useContentLanguage`). Shows itself only where there is content in
 * several languages.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useAppI18n } from "@/core/i18n";

import { useContentLanguage } from "../contentLanguage";

const props = defineProps<{ campaignId: string | null | undefined; size?: "sm" | "lg" }>();

// i18n-dynamic: common.contentLanguage.names.*
const { t } = useAppI18n();
const { languages, shown, switchable, choose } = useContentLanguage(() => props.campaignId);

const label = computed(() =>
  t("common.contentLanguage.switch", { name: t(shown.value ? `common.contentLanguage.names.${shown.value}` : "common.contentLanguage.original") }),
);
const items = computed<DropdownItem[]>(() =>
  languages.value.map((language) => ({
    label: t(`common.contentLanguage.names.${language}`),
    active: shown.value === language,
    track: "content.language.switch",
    action: () => void choose(language),
  })),
);
</script>

<template>
  <DropdownMenu
    v-if="switchable"
    :items="items"
    :label="label"
  >
    <template #trigger="{ open, toggle }">
      <BaseButton
        variant="quiet"
        :size="size ?? 'lg'"
        icon="ui-globe"
        :aria-label="label"
        :title="label"
        :aria-expanded="open"
        aria-haspopup="menu"
        @click="toggle"
      >
        {{ shown?.toUpperCase() }}
      </BaseButton>
    </template>
  </DropdownMenu>
</template>

<script setup lang="ts">
/**
 * Switches the language content lists and pickers show, for the signed-in person only
 * (`useContentLanguage`). Shows itself only where the campaign has content in several languages.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useAppI18n } from "@/core/i18n";

import { useContentLanguage } from "../contentLanguage";
import type { LanguageChoice } from "../languageChoice";

const props = defineProps<{ campaignId: string | null | undefined; size?: "sm" | "lg" }>();

// i18n-dynamic: common.contentLanguage.names.*
const { t } = useAppI18n();
const { languages, choice, switchable, choose } = useContentLanguage(() => props.campaignId);

const nameOf = (value: LanguageChoice) => (value === "all" ? t("common.contentLanguage.all") : t(`common.contentLanguage.names.${value}`));
const items = computed<DropdownItem[]>(() =>
  (["all", ...languages.value] as const).map((value) => ({
    label: nameOf(value),
    active: choice.value === value,
    track: "content.language.switch",
    action: () => choose(value),
  })),
);
</script>

<template>
  <DropdownMenu
    v-if="switchable"
    :items="items"
    :label="t('common.contentLanguage.switch', { name: nameOf(choice) })"
  >
    <template #trigger="{ open, toggle }">
      <BaseButton
        variant="quiet"
        :size="size ?? 'lg'"
        icon="ui-globe"
        :aria-label="t('common.contentLanguage.switch', { name: nameOf(choice) })"
        :title="t('common.contentLanguage.switch', { name: nameOf(choice) })"
        :aria-expanded="open"
        aria-haspopup="menu"
        @click="toggle"
      >
        {{ choice === "all" ? t("common.contentLanguage.allShort") : choice.toUpperCase() }}
      </BaseButton>
    </template>
  </DropdownMenu>
</template>

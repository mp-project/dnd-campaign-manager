<script setup lang="ts">
/**
 * The globe in the head of content dialogs, peeks and pinned windows: shows the campaign's content in
 * the other language this content is translated into, for the signed-in person only. Only there
 * while this content has a translation.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import IconButton from "@/components/base/IconButton.vue";
import type { ButtonSize } from "@/components/base/types";
import type { ContentLanguage } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";
import { useContentLanguage } from "@/modules/campaign-settings/contentLanguage";

import { contentLicenseQuery } from "../queries";

const props = defineProps<{ campaignId: string | null | undefined; assetId: string; size?: ButtonSize }>();

// i18n-dynamic: common.contentLanguage.names.*
const { t } = useAppI18n();
const { shown, choose } = useContentLanguage(() => props.campaignId);
const stated = useQuery(computed(() => ({ ...contentLicenseQuery(props.campaignId ?? "", props.assetId), enabled: !!props.campaignId })));

/** The languages this content reads in besides the one it shows now. */
const others = computed<ContentLanguage[]>(() => {
  const content = stated.data.value;
  if (!content?.language || content.translations.length === 0) return [];
  const all = [content.language, ...content.translations];
  const current = shown.value && all.includes(shown.value) ? shown.value : content.language;
  return all.filter((language) => language !== current);
});
const labelOf = (language: ContentLanguage) => t("common.contentLanguage.show", { language: t(`common.contentLanguage.names.${language}`) });
const items = computed<DropdownItem[]>(() =>
  others.value.map((language) => ({ label: labelOf(language), icon: "ui-globe", track: "content.language.toggle", action: () => void choose(language) })),
);
</script>

<template>
  <IconButton
    v-if="others.length === 1"
    icon="ui-globe"
    :size="size ?? 'lg'"
    :label="labelOf(others[0]!)"
    data-track="content.language.toggle"
    @click="choose(others[0]!)"
  />
  <DropdownMenu
    v-else-if="others.length > 1"
    :items="items"
  >
    <template #trigger="{ open, toggle }">
      <IconButton
        icon="ui-globe"
        :size="size ?? 'lg'"
        :label="t('common.contentLanguage.others')"
        :aria-expanded="open"
        aria-haspopup="menu"
        @click="toggle"
      />
    </template>
  </DropdownMenu>
</template>

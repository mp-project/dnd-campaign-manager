<script setup lang="ts">
/**
 * The globe in the head of content dialogs, windows and editors: shows the same content in its
 * other language, in the place of this one. Only there while the reader may open such a version.
 * Without `choose` the page's address changes (`useLanguageVersions`); peeks, pinned windows and
 * editors that aren't a route put the version in their own place.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import IconButton from "@/components/base/IconButton.vue";
import type { ButtonSize } from "@/components/base/types";
import { useErrorText } from "@/core/api/errorText";
import { useLanguageVersions } from "@/core/content/languageVersions";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import type { ContentLicenseStatement } from "../api";
import { contentLicenseQuery } from "../queries";

type Version = ContentLicenseStatement["versions"][number];

const props = defineProps<{
  campaignId: string | null | undefined;
  assetId: string;
  size?: ButtonSize;
  choose?: (assetId: string, found: { id: string }) => void;
}>();

// i18n-dynamic: common.contentLanguage.names.*
const { t } = useAppI18n();
const errorText = useErrorText();
const toast = useToast();
const { find, openHere } = useLanguageVersions();
const stated = useQuery(computed(() => ({ ...contentLicenseQuery(props.campaignId ?? "", props.assetId), enabled: !!props.campaignId })));
const versions = computed(() => stated.data.value?.versions ?? []);
const busy = ref(false);

const labelOf = (version: Version) => t("common.contentLanguage.open", { language: t(`common.contentLanguage.names.${version.language}`), name: version.name });

async function open(version: Version): Promise<void> {
  const content = stated.data.value;
  if (!content || !props.campaignId || busy.value) return;
  const target = { assetId: version.assetId, assetType: content.assetType };
  busy.value = true;
  try {
    if (!props.choose) {
      if (!(await openHere(props.campaignId, target))) toast.show(t("common.unavailable.UNAVAILABLE"), { tone: "danger" });
      return;
    }
    const found = await find(props.campaignId, target);
    if (found) props.choose(version.assetId, found);
    else toast.show(t("common.unavailable.UNAVAILABLE"), { tone: "danger" });
  } catch (error) {
    toast.show(errorText(error), { tone: "danger" });
  } finally {
    busy.value = false;
  }
}

const items = computed<DropdownItem[]>(() =>
  versions.value.map((version) => ({ label: labelOf(version), icon: "ui-globe", track: "content.version.open", action: () => void open(version) })),
);
</script>

<template>
  <IconButton
    v-if="versions.length === 1"
    icon="ui-globe"
    :size="size ?? 'lg'"
    :label="labelOf(versions[0]!)"
    :disabled="busy"
    data-track="content.version.open"
    @click="open(versions[0]!)"
  />
  <DropdownMenu
    v-else-if="versions.length > 1"
    :items="items"
  >
    <template #trigger="{ open: expanded, toggle }">
      <IconButton
        icon="ui-globe"
        :size="size ?? 'lg'"
        :label="t('common.contentLanguage.versions')"
        :aria-expanded="expanded"
        aria-haspopup="menu"
        @click="toggle"
      />
    </template>
  </DropdownMenu>
</template>

<script setup lang="ts">
/**
 * The order of the pictures a content package shows on its page: the covers of what it holds
 * (chosen content and what comes along). Moving one fixes the whole order shown; without a choice
 * the package orders them by kind and name. `v-model`: asset ids, the first shown first.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { contentFileIcon } from "../model";
import { packageSelectionQuery } from "../queries";

const order = defineModel<string[]>({ required: true });
const props = defineProps<{ campaignId: string; assetIds: readonly string[] }>();

const { t } = useAppI18n();
const selection = useQuery(computed(() => packageSelectionQuery(props.campaignId, props.assetIds)));
const included = computed(() => selection.data.value?.included ?? []);
const covers = useQuery(computed(() => assetCoversQuery(props.campaignId, included.value.map((entry) => entry.assetId))));

/** Content with a cover, the chosen order first, then the rest by kind and name. */
const shown = computed(() => {
  const withCover = included.value.filter((entry) => covers.data.value?.has(entry.assetId));
  const rank = (assetId: string) => {
    const index = order.value.indexOf(assetId);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  return [...withCover].sort(
    (a, b) => rank(a.assetId) - rank(b.assetId) || a.file.localeCompare(b.file) || a.title.localeCompare(b.title),
  );
});

function move(index: number, by: -1 | 1): void {
  const ids = shown.value.map((entry) => entry.assetId);
  const [moved] = ids.splice(index, 1);
  if (!moved) return;
  ids.splice(index + by, 0, moved);
  order.value = ids;
}
</script>

<template>
  <div class="grid gap-2">
    <p
      v-if="!shown.length"
      class="meta"
    >
      {{ t("marketplace.publish.pictures.none") }}
    </p>
    <ol
      v-else
      class="grid gap-1.5"
    >
      <li
        v-for="(entry, index) in shown"
        :key="entry.assetId"
        class="flex items-center gap-2.5 rounded-[6px] border border-line bg-parchment-card px-2 py-1.5"
      >
        <span class="num w-5 text-right text-ink-2">{{ index + 1 }}</span>
        <MediaImage
          class="size-10 shrink-0 rounded-[4px]"
          :campaign-id="campaignId"
          :media-id="covers.data.value?.get(entry.assetId)?.mediaId ?? ''"
          alt=""
          variant="thumbnail"
        />
        <span class="min-w-0 flex-1 truncate">{{ entry.title }}</span>
        <Icon
          :name="contentFileIcon(entry.file)"
          :size="16"
          class="shrink-0 text-ink-2"
          aria-hidden="true"
        />
        <IconButton
          icon="ui-chevron-up"
          :label="t('marketplace.publish.pictures.up', { name: entry.title })"
          :disabled="index === 0"
          data-track="marketplace.publish.pictureUp"
          @click="move(index, -1)"
        />
        <IconButton
          icon="ui-chevron-down"
          :label="t('marketplace.publish.pictures.down', { name: entry.title })"
          :disabled="index === shown.length - 1"
          data-track="marketplace.publish.pictureDown"
          @click="move(index, 1)"
        />
      </li>
    </ol>
    <div v-if="order.length">
      <BaseButton
        variant="ghost"
        icon="ui-refresh"
        data-track="marketplace.publish.pictureReset"
        @click="order = []"
      >
        {{ t("marketplace.publish.pictures.reset") }}
      </BaseButton>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The chosen discovery beside the table (desktop): its picture, name and kind, then the same body
 * its dialog shows (`ContentView.body` of its kind, the player view as the reader gets it), so the
 * preview is always the content itself. "Öffnen" opens the dialog, the arrow pins it as a window,
 * a place leads to its map in the atlas. Inside, the chain holds the shown content, so its own
 * references don't link back to it.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { provideContentChain } from "@/core/content/contentChain";
import { useContentOpener } from "@/core/content/contentOpener";
import { contentGone, useContentOfAsset } from "@/core/content/contentPeek";
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import type { Discovery } from "../discoveries";

const props = defineProps<{ campaignId: string; discovery: Discovery }>();

const { t } = useAppI18n();
const route = useRoute();
const opener = useContentOpener();
const pins = usePinnedContent();
const asset = computed(() => ({ id: props.discovery.asset.id, assetType: props.discovery.asset.assetType }));
const kind = computed(() => opener.kindOf(asset.value));
const view = computed(() => kind.value?.view ?? null);
provideContentChain(() => props.discovery.asset.id);

const covers = useQuery(computed(() => assetCoversQuery(props.campaignId, [props.discovery.asset.id])));
const cover = computed(() => covers.data.value?.get(props.discovery.asset.id) ?? null);
const found = view.value
  ? useContentOfAsset(
      () => props.campaignId,
      () => props.discovery.asset.id,
      () => view.value!,
    )
  : null;
const content = computed(() => found?.data.value ?? null);
const gone = computed(() => !!found && contentGone(found));
const atlas = computed(() =>
  props.discovery.asset.assetType === "LOCATION" && content.value
    ? {
        name: "player-locations-atlas",
        params: { campaign: route.params.campaign as string },
        query: { ort: toRefSegment(content.value.id) },
      }
    : null,
);
</script>

<template>
  <aside
    class="card flex flex-col gap-4 p-5"
    :aria-label="t('content-shares.discoveries.preview')"
  >
    <div
      v-if="cover"
      class="overflow-hidden rounded-control border border-line bg-parchment-sunk"
    >
      <MediaImage
        :campaign-id="campaignId"
        :media-id="cover.mediaId"
        :alt="cover.altText ?? ''"
        variant="display"
        class="aspect-video w-full"
      />
    </div>
    <div class="flex items-start gap-3">
      <Icon
        :name="kind?.icon ?? 'nav-entdeckungen'"
        :size="28"
        class="mt-1 shrink-0 text-gold"
      />
      <div class="min-w-0 flex-1">
        <h2 class="font-heading text-[1.375rem] leading-tight font-bold text-heading">
          {{ discovery.asset.title }}
        </h2>
      </div>
      <IconButton
        v-if="pins.campaignId === campaignId && kind?.view"
        icon="ui-herausloesen"
        :label="pins.isPinned(discovery.asset.id) ? t('common.pinned.showPinned') : t('common.pinned.pin')"
        data-track="discoveries.preview.pin"
        @click="pins.pin({ assetId: asset.id, assetType: asset.assetType })"
      />
    </div>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        v-if="opener.canOpen(asset)"
        icon="aktion-ansehen"
        @click="opener.open(asset)"
      >
        {{ t("content-shares.discoveries.open") }}
      </BaseButton>
      <BaseButton
        v-if="atlas"
        variant="ghost"
        icon="nav-orte"
        :to="atlas"
      >
        {{ t("content-shares.discoveries.atlas") }}
      </BaseButton>
    </div>
    <template v-if="view && found">
      <InfoNote v-if="gone">
        {{ t("content-shares.discoveries.gone") }}
      </InfoNote>
      <SkeletonSwitch
        v-else
        :loading="!content"
      >
        <template #skeleton>
          <Skeleton :lines="6" />
        </template>
        <div class="border-t border-line pt-4">
          <component
            :is="view.body"
            v-if="content"
            :key="discovery.asset.id"
            :campaign-id="campaignId"
            v-bind="{ [view.idProp]: content.id }"
          />
        </div>
      </SkeletonSwitch>
    </template>
  </aside>
</template>

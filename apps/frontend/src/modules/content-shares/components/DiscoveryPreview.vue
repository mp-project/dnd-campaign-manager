<script setup lang="ts">
/**
 * The chosen discovery beside the table (desktop): its picture, name and kind, then the same body
 * its dialog shows (`ContentView.body` of its kind, the player view as the reader gets it), so the
 * preview is always the content itself. "Öffnen" opens the dialog, the arrow pins it as a window,
 * a place leads to its map in the atlas. Inside, the chain holds the shown content, so its own
 * references don't link back to it.
 */
import { toRefSegment } from "@dnd/contracts";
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
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import { useContentCover, useFramedContent } from "@/modules/content-frame/frame";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";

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

const cover = useContentCover(() => props.campaignId, () => props.discovery.asset.id);
const { contentId, gone } = useFramedContent(() => props.campaignId, () => props.discovery.asset.id, view);
const atlas = computed(() =>
  props.discovery.asset.assetType === "LOCATION" && contentId.value
    ? {
        name: "player-locations-atlas",
        params: { campaign: route.params.campaign as string },
        query: { ort: toRefSegment(contentId.value) },
      }
    : null,
);
</script>

<template>
  <aside
    class="card flex flex-col gap-4 p-5"
    :aria-label="t('content-shares.discoveries.preview')"
  >
    <ContentPicture
      v-if="cover"
      :campaign-id="campaignId"
      :cover="cover"
      :alt="cover.altText ?? ''"
      variant="display"
      zoomable
      class="aspect-square max-h-72 max-w-full self-center"
    />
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
    <template v-if="view">
      <InfoNote v-if="gone">
        {{ t("content-shares.discoveries.gone") }}
      </InfoNote>
      <SkeletonSwitch
        v-else
        :loading="!contentId"
      >
        <template #skeleton>
          <Skeleton :lines="6" />
        </template>
        <div class="border-t border-line pt-4">
          <component
            :is="view.body"
            v-if="contentId"
            :key="discovery.asset.id"
            :campaign-id="campaignId"
            v-bind="{ [view.idProp]: contentId }"
          />
        </div>
      </SkeletonSwitch>
    </template>
  </aside>
</template>

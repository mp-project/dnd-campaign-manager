<script setup lang="ts">
/**
 * The middle of the board: the scene shown (picture and text read aloud), revealed content or a
 * character with its player view, a picture by itself, or the campaign's picture while nothing is shown.
 */
import { computed } from "vue";

import Skeleton from "@/components/base/Skeleton.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import { provideContentChain } from "@/core/content/contentChain";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useContentCover, useFramedContent } from "@/modules/content-frame/frame";
import type { MediaLink } from "@/modules/media/api";
import CampaignPicture from "@/modules/media/components/CampaignPicture.vue";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";
import { provideShownPicture } from "@/modules/media/shownPicture";

import type { GameBoard } from "../../api";

const props = defineProps<{ campaignId: string; shown: GameBoard["shown"]; campaignPicture: MediaLink | null }>();
const emit = defineEmits<{ pictureFailed: [] }>();

const { t } = useAppI18n();
const opener = useContentOpener();
const scene = computed(() => (props.shown?.kind === "SCENE" ? props.shown : null));
const picture = computed(() => (props.shown?.kind === "PICTURE" ? props.shown : null));
const asset = computed(() => (props.shown?.kind === "CONTENT" ? props.shown.asset : null));
const kind = computed(() => (asset.value ? opener.kindOf(asset.value) : null));
const view = computed(() => kind.value?.view ?? null);
provideContentChain(() => asset.value?.id ?? "");
const frameId = () => asset.value?.id ?? null;
const cover = useContentCover(() => props.campaignId, frameId);
provideShownPicture(() => cover.value?.mediaId);
const { contentId, gone } = useFramedContent(() => props.campaignId, () => asset.value?.id ?? "", view);
</script>

<template>
  <article
    class="card grid gap-4 p-3 shadow-soft md:p-4"
    aria-live="polite"
  >
    <template v-if="scene">
      <img
        v-if="scene.picture"
        :src="scene.picture.link.url"
        :alt="scene.picture.altText ?? ''"
        class="max-h-[60dvh] w-full rounded-control bg-navy-950 object-contain"
        @error="emit('pictureFailed')"
      >
      <SafeHtml
        v-if="scene.readAloudHtml"
        :html="scene.readAloudHtml"
        class="px-1 font-heading text-[1.125rem] leading-relaxed md:px-2 md:text-[1.25rem]"
      />
    </template>
    <template v-else-if="picture">
      <img
        v-if="picture.picture"
        :src="picture.picture.link.url"
        :alt="picture.picture.altText ?? ''"
        class="max-h-[80dvh] w-full rounded-control bg-navy-950 object-contain"
        @error="emit('pictureFailed')"
      >
      <p
        v-else
        class="px-1 py-12 text-center text-ink-2"
      >
        {{ t("game-table.board.picturePreparing") }}
      </p>
    </template>
    <template v-else-if="asset && !gone">
      <ContentPicture
        v-if="cover"
        :campaign-id="campaignId"
        :cover="cover"
        :alt="cover.altText ?? ''"
        variant="display"
        framing
        zoomable
        class="aspect-square w-full max-w-110 justify-self-center"
      />
      <h2 class="px-1 font-heading text-[1.625rem] leading-tight font-bold text-heading md:px-2">
        {{ asset.title }}
      </h2>
      <div class="px-1 md:px-2">
        <component
          :is="view.body"
          v-if="view && contentId"
          :key="asset.id"
          :campaign-id="campaignId"
          v-bind="{ [view.idProp]: contentId }"
        />
        <Skeleton
          v-else
          :lines="5"
        />
      </div>
    </template>
    <template v-else>
      <div class="aspect-[2/1] overflow-hidden rounded-control">
        <CampaignPicture
          :campaign-id="campaignId"
          :link="campaignPicture"
          :seal-size="120"
        />
      </div>
      <p class="px-1 pb-1 text-center text-ink-2 md:px-2">
        {{ t("game-table.player.nothing") }}
      </p>
    </template>
  </article>
</template>

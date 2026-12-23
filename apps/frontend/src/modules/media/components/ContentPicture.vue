<script setup lang="ts">
/**
 * The picture of a content in a square frame (lists, overviews, editor heads): the part its editors
 * chose, else the whole picture, smaller where it isn't square. Without a picture the default slot
 * or the `icon` takes its place, at the same size. With `zoomable` a click opens the whole picture,
 * with the buttons the open page adds to it (`providePictureAction`).
 * Decorative next to the name, unless `alt` names it. Nothing for a picture the frame around shows
 * large already (`provideShownPicture`); that frame's own picture is `framing`.
 */
import { computed, ref } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useAppI18n } from "@/core/i18n";
import { usePictureActions } from "@/core/ui/pictureActions";

import type { AssetCover, MediaVariant } from "../api";
import { useShownPicture } from "../shownPicture";
import MediaImage from "./MediaImage.vue";

defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    campaignId: string;
    cover: Pick<AssetCover, "mediaId" | "crop"> | null | undefined;
    /** Side in pixels, the same with and without a picture; without it the class gives the size. */
    size?: number;
    variant?: MediaVariant;
    alt?: string;
    icon?: IconName;
    iconSize?: number;
    iconClass?: string;
    zoomable?: boolean;
    framing?: boolean;
  }>(),
  { size: undefined, variant: "thumbnail", alt: "", icon: "ui-image", iconSize: 24, iconClass: "text-brand" },
);
defineSlots<{ default?(): unknown }>();

const { t } = useAppI18n();
const whole = ref(false);
const pictureActions = usePictureActions();
const framed = useShownPicture();
const repeated = computed(() => !props.framing && !!props.cover && props.cover.mediaId === framed.value);
</script>

<template>
  <component
    :is="cover && zoomable ? 'button' : 'span'"
    v-if="!repeated"
    class="flex shrink-0 items-center justify-center overflow-hidden rounded-control border border-gold/60 bg-parchment-sunk"
    :class="cover && zoomable && 'cursor-zoom-in transition-shadow hover:ring-2 hover:ring-gold/60'"
    :style="size ? { width: `${size}px`, height: `${size}px` } : undefined"
    v-bind="cover && zoomable ? { ...$attrs, type: 'button', 'aria-label': alt ? t('media.wholeNamed', { name: alt }) : t('media.whole'), title: t('media.whole') } : $attrs"
    @click="cover && zoomable && (whole = true)"
  >
    <MediaImage
      v-if="cover"
      :campaign-id="campaignId"
      :media-id="cover.mediaId"
      :crop="cover.crop"
      :alt="alt"
      :variant="variant"
      fit="contain"
      class="size-full"
    />
    <slot v-else>
      <Icon
        :name="icon"
        :size="iconSize"
        :class="iconClass"
      />
    </slot>
  </component>
  <ModalDialog
    v-if="cover && zoomable"
    v-model="whole"
    :title="alt || t('media.picture')"
    width="min(72rem, 100%)"
  >
    <template
      v-if="pictureActions.length"
      #actions
    >
      <component
        :is="action"
        v-for="(action, index) in pictureActions"
        :key="index"
        :campaign-id="campaignId"
        :media-id="cover.mediaId"
      />
    </template>
    <MediaImage
      :campaign-id="campaignId"
      :media-id="cover.mediaId"
      :alt="alt"
      variant="display"
      fit="contain"
      class="h-[70dvh] w-full"
    />
  </ModalDialog>
</template>

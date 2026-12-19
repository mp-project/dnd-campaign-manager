<script setup lang="ts">
/**
 * An uploaded image of a campaign. The browser can't send the session token with `<img src>`, so
 * the image asks the API for a signed link first (several images of a page in one request) and
 * shows that. It fills the box its class gives it: a calm placeholder while loading, an hourglass
 * while the file is still being checked or its smaller copies made (the link is a 404 then; the
 * realtime message `media` reloads it once ready), an image symbol when the file can't be shown.
 * With `crop` it shows only that part, for which its box has to be square.
 * An image that fails to load gets one more try. Full views that know the file's state (`status`)
 * ask for no link while it is being scanned and show a blocked file as such.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import { isApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

import type { MediaVariant, PictureCrop } from "../api";
import { cropStyle } from "../crop";
import { type MediaFileStatus, scanStateOf } from "../fileScan";
import { mediaLinkQuery } from "../queries";

const props = withDefaults(
  defineProps<{
    campaignId: string;
    mediaId: string;
    /** Required; "" marks a purely decorative image. */
    alt: string;
    variant?: MediaVariant;
    /** `contain` shows the whole picture, `cover` fills the box. */
    fit?: "cover" | "contain";
    /** The file's state where the answer names it (editors); without it the link decides. */
    status?: MediaFileStatus | undefined;
    /** The part to show; null or missing: as `fit` says. */
    crop?: PictureCrop | null | undefined;
  }>(),
  { variant: undefined, fit: "cover", status: undefined, crop: undefined },
);

const emit = defineEmits<{
  /** The picture's own size once it loaded (maps take its proportions). */
  loaded: [size: { width: number; height: number }];
}>();

const { t } = useAppI18n();
/** A small part of a thumbnail would be blurred. */
const variant = computed(() => (props.variant === "thumbnail" && props.crop && props.crop.width < 0.5 ? "display" : props.variant));
const scan = computed(() => scanStateOf(props.status));
const link = useQuery(
  computed(() => ({ ...mediaLinkQuery(props.campaignId, props.mediaId, variant.value), enabled: scan.value === null })),
);
const url = computed(() => (scan.value === null ? (link.data.value?.url ?? null) : null));
/** No content yet: a file being scanned, or a picture whose copies for players aren't made yet. */
const preparing = computed(
  () => scan.value === "pending" || (!url.value && isApiError(link.error.value) && link.error.value.status === 404),
);
/** Whether the current image already had its second chance; a successful load gives it back. */
const retried = ref(false);
const broken = ref(false);
/** Changing it mounts the `<img>` anew, which loads the same address again. */
const attempt = ref(0);

watch(
  () => [props.campaignId, props.mediaId, variant.value],
  () => {
    retried.value = false;
    broken.value = false;
  },
);

function onLoad(event: Event) {
  retried.value = false;
  const image = event.target as HTMLImageElement;
  if (image.naturalWidth && image.naturalHeight) emit("loaded", { width: image.naturalWidth, height: image.naturalHeight });
}

/**
 * One more try per failure streak: a fresh link if the old one expired (or the dev server lost its
 * key), else the same link again, since links stay the same within their time window and the
 * failure may have been the network.
 */
async function onLoadError() {
  if (retried.value) {
    broken.value = true;
    return;
  }

  retried.value = true;
  const failedUrl = url.value;
  await link.refetch();

  if (url.value === failedUrl) {
    attempt.value += 1;
  }
}
</script>

<template>
  <span
    class="block overflow-hidden"
    :class="fit === 'contain' ? 'bg-transparent' : 'bg-parchment-sunk'"
    :aria-busy="link.isPending.value ? 'true' : undefined"
  >
    <img
      v-if="url && !broken"
      :key="attempt"
      :src="url"
      :alt="alt"
      :class="crop ? 'h-auto max-w-none origin-top-left' : ['size-full', fit === 'contain' ? 'object-contain' : 'object-cover']"
      :style="crop ? cropStyle(crop) : undefined"
      loading="lazy"
      decoding="async"
      @load="onLoad"
      @error="onLoadError"
    >
    <span
      v-else-if="scan === 'blocked'"
      class="flex size-full items-center justify-center text-danger"
      role="img"
      :aria-label="t('media.scan.blockedNamed', { name: alt || t('media.scan.blocked') })"
      :title="t('media.scan.blockedHint')"
    >
      <Icon
        name="ui-shield"
        :size="20"
      />
    </span>
    <span
      v-else-if="preparing"
      class="flex size-full items-center justify-center text-ink-3"
      role="img"
      :aria-label="alt ? t('media.preparingNamed', { name: alt }) : t('media.preparing')"
      :title="t('media.preparing')"
    >
      <Icon
        name="ui-hourglass"
        :size="20"
      />
    </span>
    <span
      v-else-if="broken || link.isError.value"
      class="flex size-full items-center justify-center text-ink-3"
      :role="alt ? 'img' : undefined"
      :aria-label="alt || undefined"
    >
      <Icon
        name="ui-image"
        :size="20"
      />
    </span>
  </span>
</template>

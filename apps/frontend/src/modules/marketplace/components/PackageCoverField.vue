<script setup lang="ts">
/**
 * The package's cover: a picture of the campaign (a new one can be uploaded right here), none, or
 * for a new version the cover of the version before. The package takes a frozen copy of the
 * picture's web version when it is built, so later changes in the campaign don't reach it; a
 * picture whose web version isn't made yet is refused on submitting (`coverUnavailable`).
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { uploadMediaFile } from "@/modules/media/upload";

import type { CoverChoice } from "../publishing";
import { campaignImagesQuery } from "../queries";

const model = defineModel<CoverChoice>({ required: true });
const props = defineProps<{ campaignId: string; canKeep: boolean; error?: string | undefined }>();

const { t } = useAppI18n();
const queryClient = useQueryClient();

const images = useQuery(computed(() => campaignImagesQuery(props.campaignId)));
const usable = computed(() => (images.data.value ?? []).filter((file) => file.status !== "QUARANTINED"));

const input = ref<HTMLInputElement>();
const uploading = ref(false);
const uploadError = ref("");

async function upload(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];

  if (!file) return;
  uploading.value = true;
  uploadError.value = "";
  try {
    const stored = await uploadMediaFile(props.campaignId, file);

    model.value = stored.id;
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "media") });
  } catch (error) {
    uploadError.value = t(errorMessageKey(error));
  } finally {
    uploading.value = false;
    if (input.value) input.value.value = "";
  }
}
</script>

<template>
  <div class="grid gap-3">
    <div
      class="grid max-h-[26rem] grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4"
      role="radiogroup"
      :aria-label="t('marketplace.publish.cover')"
      :aria-invalid="error ? 'true' : undefined"
    >
      <button
        v-if="canKeep"
        type="button"
        role="radio"
        :aria-checked="model === 'keep'"
        class="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-[6px] border bg-parchment-card text-center text-[0.875rem] text-ink-2 p-2"
        :class="model === 'keep' ? 'border-primary ring-2 ring-primary' : 'border-line-strong'"
        @click="model = 'keep'"
      >
        <Icon
          name="ui-refresh"
          :size="24"
        />
        <span>{{ t("marketplace.publish.coverKeep") }}</span>
      </button>
      <button
        type="button"
        role="radio"
        :aria-checked="model === 'none'"
        class="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-[6px] border bg-parchment-card text-center text-[0.875rem] text-ink-2 p-2"
        :class="model === 'none' ? 'border-primary ring-2 ring-primary' : 'border-line-strong'"
        @click="model = 'none'"
      >
        <Icon
          name="aktion-schliessen"
          :size="24"
        />
        <span>{{ t("marketplace.publish.coverNone") }}</span>
      </button>
      <SkeletonSwitch
        v-if="images.isPending.value"
        loading
      >
        <template #skeleton>
          <Skeleton
            shape="block"
            class="aspect-[4/3]"
          />
        </template>
      </SkeletonSwitch>
      <button
        v-for="file in usable"
        v-else
        :key="file.id"
        type="button"
        role="radio"
        :aria-checked="model === file.id"
        :aria-label="file.originalName"
        class="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-[6px] border bg-parchment-card text-center text-[0.875rem] text-ink-2 overflow-hidden"
        :class="model === file.id ? 'border-primary ring-2 ring-primary' : 'border-line-strong'"
        @click="model = file.id"
      >
        <MediaImage
          class="h-full w-full"
          :campaign-id="campaignId"
          :media-id="file.id"
          :status="file.status"
          variant="thumbnail"
          alt=""
        />
      </button>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <input
        ref="input"
        type="file"
        accept="image/*"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        @change="upload"
      >
      <BaseButton
        icon="ui-upload"
        :loading="uploading"
        data-track="marketplace.publish.coverUpload"
        @click="input?.click()"
      >
        {{ t("marketplace.publish.coverUpload") }}
      </BaseButton>
      <span class="meta">{{ t("marketplace.publish.coverHint") }}</span>
    </div>
    <InfoNote
      v-if="images.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(images.error.value)) }}
    </InfoNote>
    <p
      v-if="uploadError || error"
      class="text-[0.9375rem] text-danger"
      role="alert"
    >
      {{ uploadError || error }}
    </p>
  </div>
</template>

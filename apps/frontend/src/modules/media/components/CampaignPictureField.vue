<script setup lang="ts">
/**
 * The campaign's picture for its game master (settings › Allgemein, the overview's banner): shows
 * it, uploads a new one (stored as an image file of the campaign, then chosen) and takes it off (the
 * file stays among the campaign's pictures). Saved at once. Until the worker made its display
 * variant the field says the picture is being prepared; the dashboard shows it from then on.
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey, meKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";

import { setCampaignPicture } from "../api";
import { campaignPictureQuery } from "../queries";
import { uploadMediaFile } from "../upload";
import CampaignPicture from "./CampaignPicture.vue";

const props = defineProps<{ campaignId: string; disabled?: boolean }>();

const ACCEPTED = "image/png,image/jpeg,image/webp,image/gif";

const { t } = useAppI18n();
const queryClient = useQueryClient();
const picture = useQuery(computed(() => campaignPictureQuery(props.campaignId)));
const input = ref<HTMLInputElement>();
const busy = ref<"upload" | "remove" | null>(null);
const progress = ref(0);
const failure = ref("");

const chosen = computed(() => !!picture.data.value?.mediaId);
/** Chosen, but its display variant isn't made yet (or the file is still being scanned). */
const preparing = computed(() => chosen.value && !picture.data.value?.link);

async function refresh(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "media") }),
    queryClient.invalidateQueries({ queryKey: meKey("campaign-pictures") }),
  ]);
}

async function run(kind: "upload" | "remove", work: () => Promise<void>): Promise<void> {
  busy.value = kind;
  failure.value = "";
  try {
    await work();
    await refresh();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = null;
    progress.value = 0;
  }
}

async function onFile(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = "";
  if (!file) return;
  await run("upload", async () => {
    const stored = await uploadMediaFile(props.campaignId, file, (sent, total) => {
      progress.value = Math.round((sent / total) * 100);
    });
    await setCampaignPicture(props.campaignId, stored.id);
  });
}

function remove(): Promise<void> {
  return run("remove", async () => {
    await setCampaignPicture(props.campaignId, null);
  });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-start gap-4">
      <div class="relative h-32 w-full shrink-0 overflow-hidden rounded-[6px] border border-gold-soft sm:w-56">
        <CampaignPicture
          :campaign-id="campaignId"
          :link="picture.data.value?.link"
        />
        <p
          v-if="preparing"
          class="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-navy-950/80 px-2 py-1 text-[0.875rem] text-parchment"
        >
          <Icon
            name="ui-hourglass"
            :size="16"
          />{{ t("media.campaignPicture.preparing") }}
        </p>
      </div>
      <div class="flex min-w-0 flex-[1_1_16rem] flex-col gap-2">
        <p class="text-ink-2">
          {{ t("media.campaignPicture.hint") }}
        </p>
        <div class="flex flex-wrap gap-2">
          <BaseButton
            icon="ui-upload"
            :loading="busy === 'upload'"
            :disabled="disabled || (busy !== null && busy !== 'upload')"
            @click="input?.click()"
          >
            {{
              busy === "upload" && progress > 0
                ? t("media.cover.uploading", { progress })
                : chosen
                  ? t("media.campaignPicture.replace")
                  : t("media.campaignPicture.upload")
            }}
          </BaseButton>
          <BaseButton
            v-if="chosen"
            variant="ghost"
            icon="aktion-loeschen"
            :loading="busy === 'remove'"
            :disabled="disabled || (busy !== null && busy !== 'remove')"
            @click="remove"
          >
            {{ t("media.campaignPicture.remove") }}
          </BaseButton>
        </div>
        <p class="text-ink-3">
          {{ t("media.campaignPicture.types") }}
        </p>
        <input
          ref="input"
          type="file"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          :accept="ACCEPTED"
          @change="onFile"
        >
      </div>
    </div>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
    >
      {{ failure }}
    </InfoNote>
  </div>
</template>

<script setup lang="ts">
/**
 * The further pictures (`GALLERY`) of one content in its editor: several uploaded at once, each with
 * its caption, its description and whether players see it with the content (off at first, so a clue
 * stays hidden until it is shown on the board), in an order of their own. Every change is saved at
 * once, like the cover; before the content is saved the editor mounts nothing.
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";

import { type AssetMedia, attachMedia, detachMedia, updateAssetMedia } from "../api";
import { assetMediaQuery } from "../queries";
import { uploadMediaFile } from "../upload";
import MediaImage from "./MediaImage.vue";

const props = defineProps<{
  campaignId: string;
  assetId: string;
  /** Text for screen readers until somebody writes a better one (the content's name). */
  defaultAlt: string;
}>();

const ACCEPTED = "image/png,image/jpeg,image/webp,image/gif";

const { t } = useAppI18n();
const queryClient = useQueryClient();
const media = useQuery(computed(() => assetMediaQuery(props.campaignId, props.assetId)));

type FullAssignment = Extract<AssetMedia, { view: "FULL" }>;
const pictures = computed(() =>
  (media.data.value?.data ?? [])
    .filter((item): item is FullAssignment => item.view === "FULL" && item.role === "GALLERY" && item.language === null)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id)),
);

const input = ref<HTMLInputElement | null>(null);
const busy = ref<string | null>(null);
const uploaded = ref({ done: 0, count: 0 });
const failure = ref("");
const drafts = ref<Record<string, { caption?: string; altText?: string }>>({});

let queue: Promise<void> = Promise.resolve();

/**
 * Runs one change after the other, so a click that ends typing (the caption saves on blur) still
 * counts; each change reads the picture's version only when its turn comes (`fresh`).
 */
function run(kind: string, work: () => Promise<unknown>): Promise<void> {
  queue = queue.then(() => execute(kind, work));
  return queue;
}

function fresh(id: string): FullAssignment | undefined {
  return pictures.value.find((picture) => picture.id === id);
}

async function execute(kind: string, work: () => Promise<unknown>): Promise<void> {
  busy.value = kind;
  failure.value = "";
  try {
    await work();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = null;
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "media") });
  }
}

async function onFiles(event: Event): Promise<void> {
  const files = [...((event.target as HTMLInputElement).files ?? [])];
  (event.target as HTMLInputElement).value = "";
  if (files.length === 0) return;
  const next = Math.max(-1, ...pictures.value.map((picture) => picture.displayOrder)) + 1;
  uploaded.value = { done: 0, count: files.length };
  await run("upload", async () => {
    for (const [index, file] of files.entries()) {
      const stored = await uploadMediaFile(props.campaignId, file, undefined, { assetId: props.assetId });
      await attachMedia(props.campaignId, props.assetId, {
        mediaId: stored.id,
        role: "GALLERY",
        displayOrder: next + index,
        visibility: "GM_ONLY",
        altText: props.defaultAlt,
      });
      uploaded.value = { ...uploaded.value, done: index + 1 };
    }
  });
}

function textOf(picture: FullAssignment, field: "caption" | "altText"): string {
  return drafts.value[picture.id]?.[field] ?? picture[field] ?? "";
}

function setText(picture: FullAssignment, field: "caption" | "altText", value: string): void {
  drafts.value = { ...drafts.value, [picture.id]: { ...drafts.value[picture.id], [field]: value } };
}

function saveText(picture: FullAssignment, field: "caption" | "altText"): Promise<void> {
  const text = textOf(picture, field).trim();
  drafts.value = { ...drafts.value, [picture.id]: { ...drafts.value[picture.id], [field]: undefined } };
  if (text === (picture[field] ?? "")) return Promise.resolve();
  if (!text && field === "altText" && picture.visibility === "WITH_ASSET") return Promise.resolve();
  return run(picture.id, async () => {
    const current = fresh(picture.id);
    if (current) await updateAssetMedia(props.campaignId, props.assetId, current.id, { [field]: text || null, expectedVersion: current.version });
  });
}

function setVisible(picture: FullAssignment, visible: boolean): Promise<void> {
  return run(picture.id, async () => {
    const current = fresh(picture.id);
    if (!current) return;
    await updateAssetMedia(props.campaignId, props.assetId, current.id, {
      visibility: visible ? "WITH_ASSET" : "GM_ONLY",
      ...(visible && !current.altText ? { altText: props.defaultAlt } : {}),
      expectedVersion: current.version,
    });
  });
}

function move(index: number, step: number): Promise<void> {
  const movedId = pictures.value[index]?.id;
  return run("order", async () => {
    const order = [...pictures.value];
    const from = order.findIndex((picture) => picture.id === movedId);
    if (from < 0 || from + step < 0 || from + step >= order.length) return;
    const [moved] = order.splice(from, 1);
    order.splice(from + step, 0, moved!);
    for (const [position, picture] of order.entries()) {
      if (picture.displayOrder !== position) {
        await updateAssetMedia(props.campaignId, props.assetId, picture.id, { displayOrder: position, expectedVersion: picture.version });
      }
    }
  });
}

function remove(picture: FullAssignment): Promise<void> {
  return run(`remove:${picture.id}`, () => detachMedia(props.campaignId, props.assetId, picture.id));
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-ink-2">
      {{ t("media.gallery.hint") }}
    </p>
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton
        icon="ui-upload"
        :loading="busy === 'upload'"
        data-track="media.gallery.upload"
        @click="input?.click()"
      >
        {{ busy === "upload" ? t("media.gallery.uploading", uploaded) : t("media.gallery.upload") }}
      </BaseButton>
      <span class="text-ink-3">{{ t("media.gallery.types") }}</span>
      <input
        ref="input"
        type="file"
        multiple
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        :accept="ACCEPTED"
        @change="onFiles"
      >
    </div>
    <p
      v-if="!pictures.length && !media.isPending.value"
      class="text-ink-3"
    >
      {{ t("media.gallery.none") }}
    </p>
    <ol class="grid gap-4">
      <li
        v-for="(picture, index) in pictures"
        :key="picture.id"
        class="card-sunk flex flex-col gap-3 p-3 @md:flex-row"
        :aria-label="t('media.gallery.item', { index: index + 1 })"
      >
        <div class="flex aspect-square w-full max-w-40 shrink-0 items-center justify-center overflow-hidden rounded-control bg-parchment-sunk">
          <MediaImage
            :campaign-id="campaignId"
            :media-id="picture.mediaId"
            :alt="picture.altText ?? ''"
            :status="picture.media.status"
            variant="thumbnail"
            fit="contain"
            class="size-full"
          />
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-3">
          <FormField
            v-slot="f"
            :label="t('media.gallery.caption')"
          >
            <TextInput
              :id="f.id"
              :model-value="textOf(picture, 'caption')"
              :disabled="busy === 'upload'"
              @update:model-value="setText(picture, 'caption', String($event))"
              @blur="saveText(picture, 'caption')"
              @keydown.enter.prevent="saveText(picture, 'caption')"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('media.gallery.altText')"
            :hint="t('media.cover.altTextHint')"
          >
            <TextInput
              :id="f.id"
              :model-value="textOf(picture, 'altText')"
              :aria-describedby="f.describedby"
              :disabled="busy === 'upload'"
              @update:model-value="setText(picture, 'altText', String($event))"
              @blur="saveText(picture, 'altText')"
              @keydown.enter.prevent="saveText(picture, 'altText')"
            />
          </FormField>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <ToggleSwitch
              :model-value="picture.visibility === 'WITH_ASSET'"
              :label="t('media.gallery.forPlayers')"
              :disabled="busy === 'upload'"
              @update:model-value="setVisible(picture, $event)"
            />
            <div class="flex gap-1">
              <IconButton
                icon="ui-chevron-up"
                :label="t('media.gallery.moveUp')"
                :disabled="index === 0 || busy === 'upload'"
                data-track="media.gallery.moveUp"
                @click="move(index, -1)"
              />
              <IconButton
                icon="ui-chevron-down"
                :label="t('media.gallery.moveDown')"
                :disabled="index === pictures.length - 1 || busy === 'upload'"
                data-track="media.gallery.moveDown"
                @click="move(index, 1)"
              />
              <IconButton
                icon="aktion-loeschen"
                :label="t('media.gallery.remove')"
                :loading="busy === `remove:${picture.id}`"
                :disabled="busy === 'upload'"
                data-track="media.gallery.remove"
                @click="remove(picture)"
              />
            </div>
          </div>
        </div>
      </li>
    </ol>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
    >
      {{ failure }}
    </InfoNote>
  </div>
</template>

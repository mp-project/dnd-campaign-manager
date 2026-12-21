<script setup lang="ts">
/**
 * The cover picture (or, with `role="MAP"`, the map of a place, with `role="BATTLEMAP"` the battle
 * map of an encounter) of one asset in an editor: shows
 * it, uploads a new one (replacing the old),
 * removes it, and keeps its text for screen readers and whether players see it with the content.
 * Every change is saved at once (like the links of an asset), not with the editor's form. Before
 * the content is saved there is nothing to attach to; the editor says so instead of mounting this.
 * With `language` it is the picture of that translation: the original's with a description in the
 * language, until one of its own takes its place (removing that shows the original's again).
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import type { ContentLanguage } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";

import { type AssetMedia, attachMedia, detachMedia, type PictureRole, type PictureCrop, updateAssetMedia } from "../api";
import { scanStateOf } from "../fileScan";
import { assetMediaQuery } from "../queries";
import { uploadMediaFile } from "../upload";
import MediaImage from "./MediaImage.vue";
import PictureCropDialog from "./PictureCropDialog.vue";

const props = defineProps<{
  campaignId: string;
  assetId: string;
  /** Text for screen readers until somebody writes a better one (the content's name). */
  defaultAlt: string;
  /** `contain` for cut-out pictures (items), `cover` fills the frame. */
  fit?: "cover" | "contain";
  /** Which picture: the cover (default), a place's map or an encounter's battle map. */
  role?: PictureRole;
  /** The translation the picture is for; without it the original, which every language shows. */
  language?: ContentLanguage;
}>();
const role = computed<PictureRole>(() => props.role ?? "COVER");
/** Texts that differ between cover and map. */
// i18n-dynamic: media.cover.*, media.map.*, media.battlemap.*
const text = computed(() => (role.value === "MAP" ? "media.map" : role.value === "BATTLEMAP" ? "media.battlemap" : "media.cover") as "media.cover");

/** Picture types the variants are made of; anything else would never reach players. */
const ACCEPTED = "image/png,image/jpeg,image/webp,image/gif";

const { t } = useAppI18n();
const queryClient = useQueryClient();
/** Choosing the part of the cover that is shown. */
const cropping = ref(false);
const media = useQuery(computed(() => assetMediaQuery(props.campaignId, props.assetId)));

type FullAssignment = Extract<AssetMedia, { view: "FULL" }>;
/** The primary cover first, then by order: what lists and dialogs show. */
function coverIn(language: ContentLanguage | null): FullAssignment | null {
  const covers = (media.data.value?.data ?? []).filter(
    (item): item is FullAssignment => item.view === "FULL" && item.role === role.value && item.language === language,
  );
  return covers.find((item) => item.isPrimary) ?? covers[0] ?? null;
}
const own = computed(() => coverIn(props.language ?? null));
const original = computed(() => coverIn(null));
const cover = computed(() => own.value ?? original.value);
/** The original's picture shown in a translation: only its description can be changed. */
const inherited = computed(() => !own.value && !!original.value);
const storedAlt = computed(() =>
  (inherited.value && props.language ? cover.value?.translations[props.language]?.altText : cover.value?.altText) ?? "",
);

const input = ref<HTMLInputElement | null>(null);
const busy = ref<"upload" | "remove" | "alt" | "visibility" | "crop" | null>(null);
const progress = ref(0);
const failure = ref("");
const altText = ref("");
watch([cover, storedAlt], () => (altText.value = storedAlt.value), { immediate: true });
const scan = computed(() => scanStateOf(cover.value?.media.status));

async function refresh(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "media") });
}

async function run(kind: NonNullable<typeof busy.value>, work: () => Promise<unknown>): Promise<void> {
  busy.value = kind;
  failure.value = "";
  try {
    await work();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = null;
    await refresh();
  }
}

async function onFile(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  (event.target as HTMLInputElement).value = "";
  if (!file) return;
  progress.value = 0;
  await run("upload", async () => {
    const uploaded = await uploadMediaFile(
      props.campaignId,
      file,
      (sent, total) => {
        progress.value = Math.round((sent / total) * 100);
      },
      { assetId: props.assetId },
    );
    const old = own.value;
    // The new picture first (as primary it takes the old one's place), so a refused attach keeps
    // the old cover. A file still being scanned is attached too; it shows once it is checked.
    await attachMedia(props.campaignId, props.assetId, {
      mediaId: uploaded.id,
      role: role.value,
      isPrimary: true,
      language: props.language ?? null,
      visibility: (old ?? original.value)?.visibility ?? "WITH_ASSET",
      altText: old?.altText ?? (storedAlt.value || props.defaultAlt),
    });
    if (old) await detachMedia(props.campaignId, props.assetId, old.id);
  });
}

function remove(): Promise<void> {
  const current = own.value;
  if (!current) return Promise.resolve();
  return run("remove", () => detachMedia(props.campaignId, props.assetId, current.id));
}

function saveAlt(): Promise<void> {
  const current = cover.value;
  const text = altText.value.trim();
  if (!current || text === storedAlt.value) return Promise.resolve();
  const { language } = props;
  if (inherited.value && language) {
    const texts = { ...current.translations[language], altText: text || undefined };
    return run("alt", () =>
      updateAssetMedia(props.campaignId, props.assetId, current.id, {
        translations: { ...current.translations, [language]: texts },
        expectedVersion: current.version,
      }),
    );
  }
  if (!text && current.visibility === "WITH_ASSET") {
    // Players need the text; keep the stored one rather than refuse.
    altText.value = current.altText ?? "";
    return Promise.resolve();
  }
  return run("alt", () =>
    updateAssetMedia(props.campaignId, props.assetId, current.id, { altText: text || null, expectedVersion: current.version }),
  );
}

async function saveCrop(crop: PictureCrop | null): Promise<void> {
  const current = own.value;
  if (!current) return;
  await run("crop", () => updateAssetMedia(props.campaignId, props.assetId, current.id, { crop, expectedVersion: current.version }));
  cropping.value = false;
}

function setVisible(visible: boolean): Promise<void> {
  const current = cover.value;
  if (!current) return Promise.resolve();
  return run("visibility", () =>
    updateAssetMedia(props.campaignId, props.assetId, current.id, {
      visibility: visible ? "WITH_ASSET" : "GM_ONLY",
      ...(visible && !current.altText ? { altText: altText.value.trim() || props.defaultAlt } : {}),
      expectedVersion: current.version,
    }),
  );
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div class="card-sunk flex aspect-square w-full max-w-56 shrink-0 items-center justify-center overflow-hidden">
        <MediaImage
          v-if="cover"
          :campaign-id="campaignId"
          :media-id="cover.mediaId"
          :alt="storedAlt || (cover.altText ?? '')"
          :status="cover.media.status"
          variant="display"
          :crop="role === 'COVER' ? cover.crop : null"
          :fit="fit ?? 'contain'"
          class="size-full"
        />
        <Icon
          v-else
          name="ui-image"
          :size="48"
          class="text-ink-3"
        />
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-3">
        <p class="text-ink-2">
          {{ language ? t(inherited ? "media.cover.inherited" : "media.cover.ofLanguage") : cover ? t(`${text}.present`) : t(`${text}.none`) }}
        </p>
        <InfoNote
          v-if="scan"
          :tone="scan === 'blocked' ? 'danger' : 'info'"
        >
          {{ scan === "blocked" ? t("media.scan.blockedHint") : t("media.scan.pendingHint") }}
        </InfoNote>
        <div class="flex flex-wrap gap-2">
          <BaseButton
            icon="ui-upload"
            :loading="busy === 'upload'"
            :disabled="busy !== null && busy !== 'upload'"
            @click="input?.click()"
          >
            {{ busy === "upload" && progress > 0 ? t("media.cover.uploading", { progress }) : inherited && language ? t("media.cover.uploadOwn") : cover ? t(`${text}.replace`) : t(`${text}.upload`) }}
          </BaseButton>
          <BaseButton
            v-if="own && role === 'COVER' && !scan"
            icon="aktion-bearbeiten"
            :disabled="busy !== null"
            @click="cropping = true"
          >
            {{ t("media.crop.choose") }}
          </BaseButton>
          <BaseButton
            v-if="own"
            variant="ghost"
            icon="aktion-loeschen"
            :loading="busy === 'remove'"
            :disabled="busy !== null && busy !== 'remove'"
            @click="remove"
          >
            {{ language ? t("media.cover.removeOwn") : t(`${text}.remove`) }}
          </BaseButton>
        </div>
        <p class="text-ink-3">
          {{ t(`${text}.types`) }}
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
    <template v-if="cover">
      <FormField
        v-slot="f"
        :label="t('media.cover.altText')"
        :hint="language && inherited ? t('media.cover.altTextInherited', { text: cover.altText ?? '' }) : t('media.cover.altTextHint')"
      >
        <TextInput
          :id="f.id"
          v-model="altText"
          :aria-describedby="f.describedby"
          :disabled="busy !== null"
          @blur="saveAlt"
          @keydown.enter.prevent="saveAlt"
        />
      </FormField>
      <ToggleSwitch
        v-if="!language"
        :model-value="cover.visibility === 'WITH_ASSET'"
        :label="t('media.cover.forPlayers')"
        :description="t('media.cover.forPlayersHint')"
        :disabled="busy !== null"
        @update:model-value="setVisible"
      />
    </template>
    <PictureCropDialog
      v-if="own && role === 'COVER'"
      :key="own.mediaId"
      v-model="cropping"
      :campaign-id="campaignId"
      :media-id="own.mediaId"
      :crop="own.crop"
      :busy="busy === 'crop'"
      @save="saveCrop"
    />
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
    >
      {{ failure }}
    </InfoNote>
  </div>
</template>

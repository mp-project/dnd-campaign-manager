<script setup lang="ts">
/**
 * The music of a piece of content in its editor: a playlist (`playlist`, left out when the content
 * has none) and sounds (`sounds`; `soundKind` narrows them to ambience). Chosen from the campaign's
 * playlists and sounds; one that is archived (or gone) since stays chosen and is named as such,
 * so the content keeps naming it until it is taken off. The form keys (`playlistName`,
 * `soundsName`) mark the fields in conflicts and errors.
 */
import { computed, ref } from "vue";

import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import type { SoundKind } from "../api";
import { playlistsQuery, soundsQuery } from "../queries";

const playlist = defineModel<string | null>("playlist");
const sounds = defineModel<string[]>("sounds");
const props = defineProps<{
  campaignId: string;
  hasPlaylist?: boolean;
  hasSounds?: boolean;
  soundKind?: SoundKind;
  soundsMax: number;
  playlistName?: string;
  soundsName?: string;
  playlistHint?: string;
  soundsLabel?: string;
  soundsHint?: string;
  errors?: { playlist?: string; sounds?: string };
}>();

const { t } = useAppI18n();
const campaign = computed(() => props.campaignId);
const active = { playlists: useCampaignQuery(campaign, (id) => playlistsQuery(id)), sounds: useCampaignQuery(campaign, (id) => soundsQuery(id)) };
const archived = {
  playlists: useCampaignQuery(campaign, (id) => playlistsQuery(id, true)),
  sounds: useCampaignQuery(campaign, (id) => soundsQuery(id, true)),
};

const NONE = "";
const playlistOptions = computed(() => {
  const own = (active.playlists.data.value ?? []).map((entry) => ({ value: entry.assetId, label: entry.name }));
  const chosen = playlist.value;
  const missing = chosen && !own.some((option) => option.value === chosen) ? [{ value: chosen, label: unavailableName(chosen, "playlist") }] : [];
  return [{ value: NONE, label: t("audio.music.noPlaylist") }, ...own, ...missing];
});
const playlistValue = computed({
  get: () => playlist.value ?? NONE,
  set: (value: string) => {
    playlist.value = value || null;
  },
});

function unavailableName(assetId: string, kind: "playlist" | "sound"): string {
  const name =
    kind === "playlist"
      ? (archived.playlists.data.value ?? []).find((entry) => entry.assetId === assetId)?.name
      : (archived.sounds.data.value ?? []).find((entry) => entry.assetId === assetId)?.name;
  return name ? t("audio.music.archivedName", { name }) : t("audio.music.unavailable");
}

const offeredSounds = computed(() => (active.sounds.data.value ?? []).filter((entry) => !props.soundKind || entry.kind === props.soundKind));
const chosenSounds = computed(() =>
  (sounds.value ?? []).map((assetId) => {
    const found = (active.sounds.data.value ?? []).find((entry) => entry.assetId === assetId);
    return {
      assetId,
      name: found ? found.name : unavailableName(assetId, "sound"),
      kind: found?.kind ?? null,
      gone: !found,
    };
  }),
);
const addable = computed(() => offeredSounds.value.filter((entry) => !(sounds.value ?? []).includes(entry.assetId)));
const adding = ref(NONE);
const addOptions = computed(() => [
  { value: NONE, label: t("audio.music.addSound") },
  ...addable.value.map((entry) => ({ value: entry.assetId, label: props.soundKind ? entry.name : `${entry.name} · ${t(`audio.kinds.${entry.kind}`)}` })),
]);
const full = computed(() => (sounds.value ?? []).length >= props.soundsMax);

function add(value: string): void {
  if (value && !full.value) sounds.value = [...(sounds.value ?? []), value];
  adding.value = NONE;
}
function remove(assetId: string): void {
  sounds.value = (sounds.value ?? []).filter((id) => id !== assetId);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <FormField
      v-if="hasPlaylist"
      v-slot="f"
      :label="t('audio.music.playlist')"
      :name="playlistName"
      :hint="playlistHint ?? t('audio.music.playlistHint')"
      :error="errors?.playlist"
    >
      <SelectInput
        :id="f.id"
        v-model="playlistValue"
        :options="playlistOptions"
        :invalid="f.invalid"
        :aria-describedby="f.describedby"
      />
    </FormField>
    <FormField
      v-if="hasSounds"
      v-slot="f"
      :label="soundsLabel ?? t('audio.music.sounds')"
      :name="soundsName"
      :hint="soundsHint ?? t('audio.music.soundsHint', { max: soundsMax })"
      :error="errors?.sounds"
    >
      <div class="flex flex-col gap-2">
        <ul
          v-if="chosenSounds.length"
          class="flex flex-wrap gap-2"
        >
          <li
            v-for="entry in chosenSounds"
            :key="entry.assetId"
            class="flex items-center gap-1 rounded-control border border-line bg-parchment-card py-0.5 pr-0.5 pl-3"
            :class="entry.gone && 'border-dashed text-ink-3'"
          >
            <span>{{ entry.name }}</span>
            <!-- i18n-dynamic: audio.kinds.* -->
            <span
              v-if="entry.kind && !soundKind"
              class="meta"
            >· {{ t(`audio.kinds.${entry.kind}`) }}</span>
            <IconButton
              icon="aktion-loeschen"
              size="xs"
              :label="t('audio.music.removeSound', { name: entry.name })"
              @click="remove(entry.assetId)"
            />
          </li>
        </ul>
        <SelectInput
          :id="f.id"
          :model-value="adding"
          :options="addOptions"
          :disabled="full || addable.length === 0"
          :aria-describedby="f.describedby"
          @update:model-value="add($event as string)"
        />
      </div>
    </FormField>
  </div>
</template>

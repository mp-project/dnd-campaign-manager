<script setup lang="ts">
/**
 * The music a piece of content names, ready to play on this device (full views of scenes, places,
 * encounters and storylines, for those who read music): its playlist (or `fallbackPlaylistAssetId`,
 * a scene's storyline's) and its sounds (ambience switched on and off, effects played once). Music
 * that is archived or gone is left out; without anything playable nothing shows.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import type { Playlist, Sound } from "../api";
import { isPlayable, soundPlayable } from "../model";
import { useAudioPlayer } from "../player/store";
import { playlistsQuery, soundsQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  playlistAssetId?: string | null;
  fallbackPlaylistAssetId?: string | null;
  soundAssetIds?: readonly string[];
}>();

const { t } = useAppI18n();
const { can } = useCan();
const player = useAudioPlayer();
const allowed = computed(() => can("audio.read"));
const named = computed(() => !!(props.playlistAssetId || props.fallbackPlaylistAssetId || props.soundAssetIds?.length));
const enabled = () => allowed.value && named.value;
const campaign = computed(() => props.campaignId);
const playlists = useCampaignQuery(campaign, (id) => playlistsQuery(id), enabled);
const sounds = useCampaignQuery(campaign, (id) => soundsQuery(id), enabled);

const byAsset = (assetId: string | null | undefined) => (playlists.data.value ?? []).find((entry) => entry.assetId === assetId) ?? null;
const own = computed(() => byAsset(props.playlistAssetId));
const playlist = computed<Playlist | null>(() => (props.playlistAssetId ? own.value : byAsset(props.fallbackPlaylistAssetId)));
const inherited = computed(() => !props.playlistAssetId && !!playlist.value);
const namedSounds = computed<Sound[]>(() =>
  (props.soundAssetIds ?? [])
    .map((assetId) => (sounds.data.value ?? []).find((entry) => entry.assetId === assetId))
    .filter((entry): entry is Sound => !!entry && soundPlayable(entry)),
);
const playlistPlayable = computed(() => !!playlist.value?.tracks.some(isPlayable));
const playable = computed(() => playlistPlayable.value || namedSounds.value.length > 0);
const playing = computed(() => !!playlist.value && player.now?.playlistId === playlist.value.id && player.playing);
const layerOn = (sound: Sound) => player.layers.some((layer) => layer.soundId === sound.id);

function playPlaylist(): void {
  const chosen = playlist.value;
  if (!chosen) return;
  if (player.now?.playlistId === chosen.id) void player.toggle();
  else void player.playPlaylist(props.campaignId, chosen, 0);
}
function playSound(sound: Sound): void {
  if (sound.kind === "AMBIENCE") void player.toggleLayer(props.campaignId, sound);
  else void player.playEffect(props.campaignId, sound);
}
</script>

<template>
  <section
    v-if="allowed && playable"
    class="grid gap-2"
    :aria-label="t('audio.music.section')"
  >
    <h3 class="dialog-heading">
      {{ t("audio.music.section") }}
    </h3>
    <div class="flex flex-wrap items-center gap-2">
      <BaseButton
        v-if="playlist && playlistPlayable"
        size="sm"
        :variant="playing ? 'primary' : 'secondary'"
        :icon="playing ? 'ui-pause' : 'ui-play'"
        :aria-pressed="playing"
        @click="playPlaylist"
      >
        {{ playing ? t("audio.music.pausePlaylist", { name: playlist.name }) : t("audio.music.playPlaylist", { name: playlist.name }) }}
      </BaseButton>
      <span
        v-if="inherited && playlistPlayable"
        class="meta"
      >{{ t("audio.music.fromStoryline") }}</span>
      <BaseButton
        v-for="sound in namedSounds"
        :key="sound.id"
        size="sm"
        :variant="sound.kind === 'AMBIENCE' && layerOn(sound) ? 'primary' : 'secondary'"
        :icon="sound.kind === 'AMBIENCE' ? 'ui-volume' : 'ui-sparkle'"
        :aria-pressed="sound.kind === 'AMBIENCE' ? layerOn(sound) : undefined"
        :aria-label="sound.kind === 'AMBIENCE' ? t('audio.music.toggleAmbience', { name: sound.name }) : t('audio.effects.play', { name: sound.name })"
        @click="playSound(sound)"
      >
        {{ sound.name }}
      </BaseButton>
    </div>
  </section>
</template>

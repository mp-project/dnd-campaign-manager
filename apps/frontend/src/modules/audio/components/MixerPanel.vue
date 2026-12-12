<script setup lang="ts">
/**
 * The mixer of this browser: overall volume, music, ambience and effects, the crossfade between
 * tracks, and the ambience layers that run with their own volume (each can be ended here).
 * Saved at once per browser; nothing of it reaches the server.
 */
import IconButton from "@/components/base/IconButton.vue";
import RangeField from "@/components/base/RangeField.vue";
import { useAppI18n } from "@/core/i18n";

import { CROSSFADE_MAX_SECONDS, type MixerChannel } from "../player/mixer";
import { useAudioPlayer } from "../player/store";

const { t } = useAppI18n();
const player = useAudioPlayer();

const channels: { channel: MixerChannel; label: "audio.mixer.master" | "audio.mixer.music" | "audio.mixer.ambience" | "audio.mixer.effects" }[] = [
  { channel: "master", label: "audio.mixer.master" },
  { channel: "music", label: "audio.mixer.music" },
  { channel: "ambience", label: "audio.mixer.ambience" },
  { channel: "effects", label: "audio.mixer.effects" },
];
</script>

<template>
  <div class="flex flex-col gap-5">
    <section :aria-label="t('audio.mixer.title')">
      <h3 class="section-title mb-2">
        {{ t("audio.mixer.title") }}
      </h3>
      <div class="flex flex-col gap-1">
        <RangeField
          v-for="entry in channels"
          :key="entry.channel"
          :model-value="player.mixer[entry.channel]"
          :label="t(entry.label)"
          @update:model-value="player.setMixer(entry.channel, $event)"
        />
        <RangeField
          :model-value="player.mixer.crossfadeSeconds"
          :label="t('audio.mixer.crossfade')"
          :max="CROSSFADE_MAX_SECONDS"
          :unit="t('audio.mixer.seconds')"
          @update:model-value="player.setCrossfade($event)"
        />
      </div>
      <p class="meta mt-1">
        {{ t("audio.mixer.hint") }}
      </p>
    </section>

    <section :aria-label="t('audio.mixer.layers')">
      <h3 class="section-title mb-2">
        {{ t("audio.mixer.layers") }}
      </h3>
      <p
        v-if="player.layers.length === 0"
        class="meta"
      >
        {{ t("audio.mixer.noLayers") }}
      </p>
      <ul
        v-else
        class="flex flex-col gap-1"
      >
        <li
          v-for="layer in player.layers"
          :key="layer.soundId"
          class="grid grid-cols-[1fr_auto] items-center gap-2"
        >
          <RangeField
            :model-value="layer.volume"
            :label="layer.name"
            @update:model-value="player.setLayerVolume(layer.soundId, $event)"
          />
          <IconButton
            icon="ui-pause"
            :label="t('audio.ambience.stop', { name: layer.name })"
            @click="player.stopLayer(layer.soundId)"
          />
        </li>
      </ul>
    </section>
  </div>
</template>

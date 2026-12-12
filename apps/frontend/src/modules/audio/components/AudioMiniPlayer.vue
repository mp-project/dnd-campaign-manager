<script setup lang="ts">
/**
 * The player in the top bars while something plays (music or ambience): play/pause, the track's
 * name on wide screens, and a button opening the player with the mixer. Nothing at all otherwise,
 * so the bars of players and of pages without music stay as they are.
 */
import { ref } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import { useAudioPlayer } from "../player/store";
import PlayerDialog from "./PlayerDialog.vue";

const { t } = useAppI18n();
const player = useAudioPlayer();
const dialog = ref(false);
</script>

<template>
  <div
    v-if="player.active"
    class="flex items-center gap-1"
  >
    <button
      v-if="player.now"
      type="button"
      class="hidden size-11 items-center justify-center rounded-full text-parchment hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-gold-light md:flex"
      :aria-label="player.playing ? t('audio.player.pause') : t('audio.player.play')"
      @click="player.toggle()"
    >
      <Icon
        :name="player.playing ? 'ui-pause' : 'ui-play'"
        :size="24"
      />
    </button>
    <button
      type="button"
      class="relative flex h-11 min-w-11 items-center justify-center gap-2 rounded-control px-2 text-parchment hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-gold-light"
      :aria-label="t('audio.player.open')"
      :title="player.track?.title ?? t('audio.player.title')"
      @click="dialog = true"
    >
      <Icon
        name="ui-music"
        :size="24"
      />
      <span
        v-if="player.track"
        class="hidden max-w-48 truncate text-[0.875rem] xl:inline"
      >{{ player.track.title }}</span>
      <span
        v-if="player.playing || player.layers.length"
        class="absolute top-1.5 right-1 size-2 rounded-full bg-gold-light"
        aria-hidden="true"
      />
    </button>
    <PlayerDialog v-model="dialog" />
  </div>
</template>

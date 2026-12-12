<script setup lang="ts">
/**
 * What plays and how to steer it: track and playlist, previous / play-pause / next, and the time
 * line to jump within the track. Shared by the page "Musik & Sounds" and the player dialog of the
 * top bar. Without music it says so (ambience may still run); `hideIdle` then leaves out the
 * controls (the dialog), the page keeps them for a steady layout.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import { clockOf } from "../player/mixer";
import { useAudioPlayer } from "../player/store";

defineProps<{ hideIdle?: boolean }>();

const { t } = useAppI18n();
const player = useAudioPlayer();

const max = computed(() => Math.max(1, Math.round(player.duration)));
const progress = computed(() => `${Math.min(100, (player.position / max.value) * 100)}%`);

function onSeek(event: Event): void {
  player.seek(Number((event.target as HTMLInputElement).value));
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex min-w-0 items-center gap-3">
      <span
        class="flex size-12 shrink-0 items-center justify-center rounded-control bg-primary-soft text-brand"
        aria-hidden="true"
      >
        <Icon
          name="ui-music"
          :size="24"
        />
      </span>
      <div
        class="min-w-0 flex-1"
        aria-live="polite"
      >
        <p class="eyebrow text-ink-3">
          {{ player.now ? (player.loading ? t("audio.player.loading") : player.playing ? t("audio.player.playing") : t("audio.player.paused")) : t("audio.player.idle") }}
        </p>
        <p class="truncate font-semibold text-ink">
          {{ player.track?.title ?? t("audio.player.nothing") }}
        </p>
        <p
          v-if="player.now"
          class="meta truncate"
        >
          {{ player.track?.artist ? `${player.now.name} · ${player.track.artist}` : player.now.name }}
        </p>
      </div>
    </div>

    <div
      v-if="player.now || !hideIdle"
      class="flex items-center justify-center gap-2"
    >
      <IconButton
        icon="ui-chevron-left"
        :icon-size="24"
        :label="t('audio.player.previous')"
        :disabled="!player.now"
        @click="player.previous()"
      />
      <IconButton
        variant="primary"
        :icon="player.playing ? 'ui-pause' : 'ui-play'"
        :icon-size="24"
        :label="player.playing ? t('audio.player.pause') : t('audio.player.play')"
        :disabled="!player.now"
        class="!min-h-12 !w-12 !rounded-full !px-0"
        @click="player.toggle()"
      />
      <IconButton
        icon="ui-chevron-right"
        :icon-size="24"
        :label="t('audio.player.next')"
        :disabled="!player.now"
        @click="player.next()"
      />
    </div>

    <div
      v-if="player.now || !hideIdle"
      class="num flex items-center gap-3 text-[0.8125rem] text-ink-2"
    >
      <span class="w-12 text-right">{{ clockOf(player.position) }}</span>
      <input
        type="range"
        class="time flex-1"
        min="0"
        :max="max"
        step="1"
        :value="Math.round(player.position)"
        :disabled="!player.now"
        :aria-label="t('audio.player.position')"
        :aria-valuetext="t('audio.player.positionText', { at: clockOf(player.position), of: clockOf(player.duration) })"
        :style="{ '--progress': progress }"
        @change="onSeek"
      >
      <span class="w-12">{{ clockOf(player.duration) }}</span>
    </div>

    <InfoNote
      v-if="player.error"
      tone="danger"
    >
      {{ t(player.error) }}
    </InfoNote>
  </div>
</template>

<style scoped>
.time {
  appearance: none;
  min-height: 44px;
  background: transparent;
  cursor: pointer;
}
.time:disabled {
  cursor: default;
  opacity: 0.5;
}
.time::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: 999px;
  background: linear-gradient(to right, var(--color-primary) var(--progress), var(--color-neutral-soft) var(--progress));
}
.time::-moz-range-track {
  height: 6px;
  border-radius: 999px;
  background: linear-gradient(to right, var(--color-primary) var(--progress), var(--color-neutral-soft) var(--progress));
}
.time::-webkit-slider-thumb {
  appearance: none;
  margin-top: -5px;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: var(--color-primary);
}
.time::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border: 0;
  border-radius: 999px;
  background: var(--color-primary);
}
</style>

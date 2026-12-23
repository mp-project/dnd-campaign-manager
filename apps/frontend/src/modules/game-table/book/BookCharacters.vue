<script setup lang="ts">
/**
 * The players' characters as bookmarks at the top right of the book, with their portraits. Pointed
 * at or focused one rises and shows its name; it opens the character over both pages, and again closes it.
 * Those without room stand behind the last one.
 */
import { computed, useTemplateRef } from "vue";

import DropdownMenu from "@/components/base/DropdownMenu.vue";
import { useAppI18n } from "@/core/i18n";
import CharacterPortrait from "@/modules/characters/components/CharacterPortrait.vue";

import { useShownOnBoard } from "../boardShown";
import ShownMark from "../components/ShownMark.vue";
import type { TableCharacters } from "../tableCharacters";
import { usePeekRide } from "./peekRide";

const props = defineProps<{ campaignId: string; characters: TableCharacters; width: number }>();
const board = useShownOnBoard(() => props.campaignId);

const { t } = useAppI18n();
const MARK = 54;
const RIGHT = 56;
const entries = computed(() => props.characters.entries.value);
const room = computed(() => Math.max(2, Math.floor((props.width / 2 - RIGHT) / MARK)));
const shown = computed(() => (entries.value.length <= room.value ? entries.value : entries.value.slice(0, room.value - 1)));
const rest = computed(() =>
  entries.value.slice(shown.value.length).map((entry) => ({ label: entry.name, action: () => void props.characters.toggle(entry.id) })),
);
const marks = useTemplateRef<HTMLElement>("marks");
const ride = usePeekRide(marks, -RIGHT / 2, () => [props.width, entries.value.length]);
</script>

<template>
  <nav
    v-if="entries.length"
    ref="marks"
    class="peek-window-rider absolute bottom-full z-20 mb-1.5"
    :style="{ right: `${RIGHT}px`, transform: `translateX(${ride}px)` }"
    :aria-label="t('game-table.characters.label')"
  >
    <ul class="flex items-end gap-1.5">
      <li
        v-for="entry in shown"
        :key="entry.id"
        class="relative h-11 w-12"
      >
        <ShownMark v-if="board.isShown(entry.assetId)" />
        <button
          type="button"
          class="mark absolute inset-x-0 bottom-0 flex justify-center pt-1.5"
          :class="characters.open.value?.id === entry.id && 'is-open'"
          :aria-expanded="characters.open.value?.id === entry.id"
          :aria-busy="(characters.wanted.value === entry.id && characters.open.value?.id !== entry.id) || undefined"
          :aria-label="t('game-table.characters.of', { name: entry.name, player: entry.player })"
          data-track="game-table.character.open"
          @pointerenter="characters.prepare(entry.id)"
          @focus="characters.prepare(entry.id)"
          @click="characters.toggle(entry.id)"
        >
          <CharacterPortrait
            :campaign-id="campaignId"
            :name="entry.name"
            :cover="entry.cover"
            :size="36"
          />
          <span
            class="mark-name absolute top-full right-0 mt-2 grid w-max max-w-64 rounded-control border border-gold bg-parchment-card px-3 py-1.5 text-left text-ink shadow-drawer"
            aria-hidden="true"
          ><span class="truncate font-semibold">{{ entry.name }}</span><span class="meta truncate">{{ entry.player }}</span></span>
        </button>
      </li>
      <li
        v-if="rest.length"
        class="relative h-11 w-12"
      >
        <DropdownMenu :items="rest">
          <template #trigger="{ toggle, open }">
            <button
              type="button"
              class="mark absolute inset-x-0 bottom-0 flex items-center justify-center font-semibold text-parchment"
              :aria-label="t('game-table.characters.more', rest.length, { count: rest.length })"
              :aria-expanded="open"
              aria-haspopup="menu"
              data-track="game-table.character.more"
              @click="toggle"
            >
              +{{ rest.length }}
            </button>
          </template>
        </DropdownMenu>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
/* Grows out of the book instead of moving, so no gap opens below it. */
.mark {
  height: 2.75rem;
  border: 1px solid var(--color-gold);
  border-bottom: 0;
  border-radius: var(--radius-control) var(--radius-control) 0 0;
  background: linear-gradient(180deg, var(--color-brand), var(--color-primary) 60%, var(--color-primary-pressed));
  box-shadow: var(--shadow-soft);
  transition: height 220ms var(--motion-ease-spring);
}
.mark:is(:hover, :focus-visible, .is-open) {
  height: 3.25rem;
}
.mark.is-open {
  background: var(--color-gold);
}
.mark[aria-busy] {
  animation: waits 700ms ease-in-out infinite alternate;
}
.mark-name {
  opacity: 0;
  transform: translateY(-6px);
  pointer-events: none;
  transition:
    opacity 150ms ease,
    transform 200ms var(--motion-ease-out);
}
.mark:is(:hover, :focus-visible) .mark-name {
  opacity: 1;
  transform: none;
}
@keyframes waits {
  to {
    filter: brightness(1.3);
  }
}
:root[data-reduced-motion] :is(.mark, .mark-name) {
  animation: none;
  transition: none;
}
</style>

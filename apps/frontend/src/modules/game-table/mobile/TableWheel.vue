<script setup lang="ts">
/**
 * The wheel of the game table on phones: a button bottom right opens two rings around it, the
 * chapters inside, outside the players' characters and the content of scene and session, which turn
 * under the finger when there is more than fits. A chapter closes the wheel once it is there.
 */
import { computed, nextTick, ref, useTemplateRef } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import CharacterPortrait from "@/modules/characters/components/CharacterPortrait.vue";
import { useOverlay } from "@/core/ui/overlayStack";

import { type ChapterId, TABLE_CHAPTERS, type TableChapters } from "../chapters";
import ChapterIcon from "../components/ChapterIcon.vue";
import type { TableReference } from "../references";
import type { TableCharacter, TableCharacters } from "../tableCharacters";
import { angleOf, placeOnRing, turnLimit, turnToShow } from "./wheel";

const props = defineProps<{ campaignId: string; characters: TableCharacters; chapters: TableChapters; references: readonly TableReference[] }>();

// i18n-dynamic: game-table.chapters.*
const { t } = useAppI18n();
const INNER = { radius: 186, step: 84 / (TABLE_CHAPTERS.length - 1), turned: 0 };
const OUTER = { radius: 276, step: 15.5 };
const LANDED_MS = 350;

/** The outer ring: the characters first. */
const entries = computed(() => [
  ...props.characters.entries.value.map((character) => ({ assetId: character.assetId, name: character.name, character, reference: null })),
  ...props.references.map((reference) => ({ assetId: reference.assetId, name: reference.name, character: null, reference })),
]);
type Entry = { character: TableCharacter | null; reference: TableReference | null };

const open = ref(false);
/** The rings fan out from the button the moment after they are there. */
const spread = ref(false);
const turned = ref(0);
const root = useTemplateRef<HTMLElement>("root");
const toggle = useTemplateRef<HTMLElement>("toggle");

async function setOpen(next: boolean): Promise<void> {
  open.value = next;
  spread.value = false;
  if (!next) return;
  turned.value = 0;
  await nextTick();
  requestAnimationFrame(() => (spread.value = true));
}
function close(): void {
  void setOpen(false);
  toggle.value?.focus({ preventScroll: true });
}
useOverlay({ element: () => root.value, modal: true, open: () => open.value, onEscape: close });

const styleOf = ({ x, y, visible }: ReturnType<typeof placeOnRing>) => ({
  transform: spread.value ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` : "translate(0, 0) scale(0.5)",
  opacity: spread.value && visible ? 1 : 0,
  pointerEvents: spread.value && visible ? ("auto" as const) : ("none" as const),
});
const limit = computed(() => turnLimit(entries.value.length, OUTER.step));
const more = computed(() => turned.value < limit.value - 1);

async function choose(id: ChapterId): Promise<void> {
  const ready = props.chapters.status[id] === "ready";
  await props.chapters.open(id);
  if (!ready) await new Promise((resolve) => setTimeout(resolve, LANDED_MS));
  if (open.value) close();
}
function show({ character, reference }: Entry): void {
  if (dragged) return;
  close();
  if (!character) reference?.open();
  else if (props.characters.open.value?.id !== character.id) void props.characters.toggle(character.id);
}

let from: { angle: number; turned: number } | null = null;
let dragged = false;
function pointerAngle(event: PointerEvent): number {
  const box = toggle.value!.getBoundingClientRect();
  return angleOf(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
}
function down(event: PointerEvent): void {
  dragged = false;
  from = limit.value ? { angle: pointerAngle(event), turned: turned.value } : null;
}
function move(event: PointerEvent): void {
  if (!from) return;
  const by = pointerAngle(event) - from.angle;
  if (Math.abs(by) > 2) dragged = true;
  if (dragged) turned.value = Math.min(Math.max(from.turned + by, 0), limit.value);
}
/** The click that ends a drag comes right after it and opens nothing. */
function up(): void {
  from = null;
  setTimeout(() => (dragged = false));
}
const focused = (index: number) => {
  if (!from) turned.value = turnToShow(index, OUTER.step, turned.value, entries.value.length);
};
</script>

<template>
  <div
    ref="root"
    :class="open && 'fixed inset-0 z-65 touch-none overflow-hidden'"
    :role="open ? 'dialog' : undefined"
    :aria-modal="open || undefined"
    :aria-label="open ? t('game-table.wheel.label') : undefined"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <template v-if="open">
      <div
        class="veil absolute inset-0 bg-navy-950/70"
        data-track="game-table.wheel.veil"
        @click="close"
      />
      <div class="hub absolute size-0">
        <span
          v-if="entries.length"
          class="ring-band ring-outer"
          :class="spread && 'is-spread'"
          aria-hidden="true"
          @pointerdown="down"
        />
        <span
          class="ring-band ring-inner"
          :class="spread && 'is-spread'"
          aria-hidden="true"
        />
        <ul :aria-label="t('game-table.chapters.label')">
          <li
            v-for="(chapter, index) in TABLE_CHAPTERS"
            :key="chapter.id"
          >
            <button
              type="button"
              class="wheel-item text-parchment"
              :class="chapters.wanted.value === chapter.id && 'text-gold-light!'"
              :style="{ ...styleOf(placeOnRing(index, INNER)), transitionDelay: `${index * 18}ms` }"
              :aria-current="chapters.current.value === chapter.id ? 'page' : undefined"
              :aria-busy="chapters.status[chapter.id] === 'loading' || undefined"
              :data-track="`game-table.chapter.${chapter.id}`"
              @click="choose(chapter.id)"
            >
              <ChapterIcon
                :icon="chapter.icon"
                :status="chapters.status[chapter.id]"
              />
              <span class="wheel-name">{{ t(`game-table.chapters.${chapter.id}`) }}</span>
            </button>
          </li>
        </ul>
        <ul
          v-if="entries.length"
          :aria-label="t('game-table.flags.label')"
        >
          <li
            v-for="(entry, index) in entries"
            :key="entry.assetId"
          >
            <button
              type="button"
              class="wheel-item text-ink"
              :style="styleOf(placeOnRing(index, { ...OUTER, turned }))"
              data-track="game-table.flag.open"
              @pointerdown="down"
              @focus="focused(index)"
              @click="show(entry)"
            >
              <span class="flex size-8 items-center justify-center"><CharacterPortrait
                v-if="entry.character"
                :campaign-id="campaignId"
                :name="entry.name"
                :cover="entry.character.cover"
                :size="30"
              /><Icon
                v-else-if="entry.reference"
                :name="entry.reference.icon"
                :size="22"
                class="text-brand"
              /></span>
              <span class="wheel-name">{{ entry.name }}</span>
            </button>
          </li>
        </ul>
        <Icon
          v-if="more"
          name="ui-chevron-down"
          :size="20"
          class="more-hint absolute text-gold-light"
        />
      </div>
    </template>
    <button
      ref="toggle"
      type="button"
      class="hub-button flex size-15 items-center justify-center rounded-full border-2 border-gold bg-primary text-parchment-card shadow-drawer"
      :aria-expanded="open"
      :aria-label="open ? t('common.actions.close') : t('game-table.wheel.open')"
      data-track="game-table.wheel.toggle"
      @click="open ? close() : setOpen(true)"
    >
      <Icon
        :name="open ? 'aktion-schliessen' : 'ui-compass'"
        :size="28"
        class="hub-icon"
        :class="open && 'is-open'"
      />
    </button>
  </div>
</template>

<style scoped>
.hub-button {
  position: fixed;
  right: 1rem;
  bottom: calc(1rem + env(safe-area-inset-bottom));
  z-index: 46;
}
.hub {
  right: calc(1rem + 1.875rem);
  bottom: calc(1rem + 1.875rem + env(safe-area-inset-bottom));
}
.hub-icon {
  transition: transform 260ms var(--motion-ease-spring);
}
.hub-icon.is-open {
  transform: rotate(90deg);
}
.veil {
  animation: veil-in 180ms ease;
}
.ring-band {
  position: absolute;
  top: 0;
  left: 0;
  border: 1px solid var(--color-gold);
  border-radius: 9999px;
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.4);
  transition:
    transform 320ms var(--motion-ease-out),
    opacity 200ms ease;
}
.ring-band.is-spread {
  opacity: 1;
  transform: translate(-50%, -50%);
}
.ring-outer {
  width: 640px;
  height: 640px;
  background: var(--color-parchment);
  touch-action: none;
}
.ring-inner {
  width: 460px;
  height: 460px;
  background: radial-gradient(circle, var(--color-navy-800), var(--color-navy-900) 70%);
}
.wheel-item {
  position: absolute;
  top: -1.5rem;
  left: -2.125rem;
  display: flex;
  width: 4.25rem;
  height: 3rem;
  flex-direction: column;
  align-items: center;
  touch-action: none;
  user-select: none;
  transition:
    transform 300ms var(--motion-ease-out),
    opacity 160ms ease;
}
.wheel-name {
  max-width: 100%;
  overflow: hidden;
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.more-hint {
  top: 0.25rem;
  left: -17.5rem;
  animation: hint 1.2s ease-in-out infinite alternate;
}
@keyframes veil-in {
  from {
    opacity: 0;
  }
}
@keyframes hint {
  to {
    transform: translateY(4px);
  }
}
:root[data-reduced-motion] :is(.hub-icon, .veil, .ring-band, .wheel-item, .more-hint) {
  animation: none;
  transition: none;
}
</style>

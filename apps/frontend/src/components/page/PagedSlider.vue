<script setup lang="ts" generic="T">
/**
 * Many entries on the same room: pages of a few rows side by side, turned by swiping, the arrows
 * or the dots (a counter from seven pages on). As many columns as fit (`minWidth` each, at most
 * `columns`), `rows` of them per page; what fits on one page is a plain grid without controls.
 * `dark` for navy ground. The slot shows one entry.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";
import { useReducedMotion } from "@/core/motion/reducedMotion";

const GAP = 10;

const props = withDefaults(
  defineProps<{ items: readonly T[]; itemKey: (item: T) => string; label: string; rows?: number; columns?: number; minWidth?: number; dark?: boolean }>(),
  { rows: 2, columns: 3, minWidth: 200 },
);
defineSlots<{ default(props: { item: T }): unknown }>();

const { t } = useAppI18n();
const reducedMotion = useReducedMotion();
const track = ref<HTMLElement>();
const width = ref(0);
const active = ref(0);

const fitting = computed(() =>
  width.value > 0 ? Math.min(props.columns, Math.max(1, Math.floor((width.value + GAP) / (props.minWidth + GAP)))) : props.columns,
);
const pages = computed(() => {
  const size = fitting.value * props.rows;
  return Array.from({ length: Math.ceil(props.items.length / size) }, (_, index) => props.items.slice(index * size, (index + 1) * size));
});

function step(): number {
  const [first, second] = (track.value?.children ?? []) as unknown as HTMLElement[];
  return first && second ? second.offsetLeft - first.offsetLeft : 0;
}

function go(index: number, smooth = true): void {
  active.value = Math.min(Math.max(index, 0), Math.max(pages.value.length - 1, 0));
  track.value?.scrollTo?.({ left: active.value * step(), behavior: smooth && !reducedMotion.value ? "smooth" : "auto" });
}

function onScroll(): void {
  const size = step();
  if (track.value && size > 0) active.value = Math.round(track.value.scrollLeft / size);
}

watch(() => pages.value.length, () => void nextTick(() => go(active.value, false)));

let observer: ResizeObserver | undefined;
onMounted(() => {
  width.value = track.value?.clientWidth ?? 0;
  if (typeof ResizeObserver === "undefined" || !track.value) return;
  observer = new ResizeObserver(() => (width.value = track.value?.clientWidth ?? 0));
  observer.observe(track.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div
    class="min-w-0"
    role="group"
    :aria-label="label"
  >
    <div
      ref="track"
      class="slider-track no-scrollbar"
      @scroll.passive="onScroll"
    >
      <ul
        v-for="(page, index) in pages"
        :key="index"
        class="slider-page"
        :style="{ gridTemplateColumns: `repeat(${fitting}, minmax(0, 1fr))` }"
      >
        <li
          v-for="item in page"
          :key="itemKey(item)"
          class="min-w-0"
        >
          <slot :item="item" />
        </li>
      </ul>
    </div>
    <div
      v-if="pages.length > 1"
      class="mt-2 flex items-center justify-center gap-2"
    >
      <IconButton
        icon="ui-chevron-left"
        size="md"
        :variant="dark ? 'outline-gold' : 'ghost'"
        :label="t('common.slider.previous')"
        :disabled="active === 0"
        data-track="slider.previous"
        @click="go(active - 1)"
      />
      <div
        v-if="pages.length <= 6"
        class="flex items-center"
      >
        <button
          v-for="(_, index) in pages"
          :key="index"
          type="button"
          class="slider-dot"
          :aria-label="t('common.slider.page', { page: index + 1, total: pages.length })"
          :aria-current="index === active || undefined"
          data-track="slider.page"
          @click="go(index)"
        >
          <span />
        </button>
      </div>
      <span
        v-else
        class="num min-w-16 text-center text-[0.9375rem]"
        aria-live="polite"
      >{{ active + 1 }} / {{ pages.length }}</span>
      <IconButton
        icon="ui-chevron-right"
        size="md"
        :variant="dark ? 'outline-gold' : 'ghost'"
        :label="t('common.slider.next')"
        :disabled="active >= pages.length - 1"
        data-track="slider.next"
        @click="go(active + 1)"
      />
    </div>
  </div>
</template>

<style scoped>
/* The room around the pages keeps focus rings and lifted cards from being cut. */
.slider-track {
  position: relative;
  display: flex;
  gap: 0.625rem;
  margin: -0.25rem;
  padding: 0.25rem;
  overflow-x: auto;
  scroll-padding-inline: 0.25rem;
  scroll-snap-type: x mandatory;
}

.slider-page {
  display: grid;
  flex: 0 0 100%;
  gap: 0.625rem;
  align-content: start;
  scroll-snap-align: start;
}

.slider-dot {
  display: inline-flex;
  height: 2.75rem;
  width: 1.75rem;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.slider-dot span {
  height: 0.5rem;
  width: 0.5rem;
  transform: rotate(45deg);
  border: 1px solid var(--color-gold);
  transition: background 0.15s ease;
}

.slider-dot[aria-current] span { background: var(--color-gold); }
.slider-dot:focus-visible { outline: 2px solid var(--color-gold); outline-offset: -2px; border-radius: var(--radius-control); }

:root[data-reduced-motion] .slider-dot span { transition: none; }
</style>

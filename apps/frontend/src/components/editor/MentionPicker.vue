<script setup lang="ts">
/**
 * The window that opens at `@` below the line being written: "Zuletzt verwendet" on top, below it
 * the sections on the left (all, the content kinds, players and game master) and their hits on the
 * right. Arrow keys up and down move through recent items and hits, left and right change the
 * section, Enter or a click picks. The editor passes the keys on (`onKeyDown`, exposed) while the
 * focus stays in the text. Data comes from a `MentionSource`. The recent items are one row that
 * scrolls sideways once it is too wide, with arrows at the ends that only show where there is more.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import type { MentionItem, MentionSource } from "@/core/content/mentionSource";
import { useAppI18n } from "@/core/i18n";

const props = withDefaults(defineProps<{ source: MentionSource; id?: string }>(), { id: "mention-picker" });
const emit = defineEmits<{ pick: [item: MentionItem] }>();
const { t } = useAppI18n();

props.source.open();
const items = computed(() => [...props.source.recent.value, ...props.source.results.value]);
const active = ref(0);
watch(items, () => (active.value = Math.min(active.value, Math.max(items.value.length - 1, 0))));
watch([props.source.term, props.source.section], () => (active.value = 0));

const indexOf = (item: MentionItem, offset: number, index: number) => offset + index;

// "Zuletzt verwendet" as a row: arrows only where it goes on; the wheel scrolls it sideways too.
const row = ref<HTMLElement>();
const reduced = useReducedMotion();
const canLeft = ref(false);
const canRight = ref(false);
function measure(): void {
  const element = row.value;
  if (!element) return;
  canLeft.value = element.scrollLeft > 1;
  canRight.value = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
}
function slide(direction: -1 | 1): void {
  const element = row.value;
  if (!element) return;
  element.scrollBy({ left: direction * element.clientWidth * 0.7, behavior: reduced.value ? "auto" : "smooth" });
}
function onWheel(event: WheelEvent): void {
  const element = row.value;
  // A mouse wheel turns vertically; in the row it moves sideways (a trackpad already does).
  if (!element || element.scrollWidth <= element.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  event.preventDefault();
  element.scrollLeft += event.deltaY;
}
const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
watch(row, (element, before) => {
  if (before) observer?.unobserve(before);
  if (element) observer?.observe(element);
  void nextTick(measure);
});
watch(() => props.source.recent.value, () => void nextTick(measure));
// The item chosen with the arrow keys comes into view.
watch(active, async (index) => {
  await nextTick();
  if (index < props.source.recent.value.length) {
    document.getElementById(optionId(index))?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
});
onMounted(() => void nextTick(measure));
onBeforeUnmount(() => observer?.disconnect());
const optionId = (index: number) => `${props.id}-option-${index}`;

function moveSection(step: number): void {
  const sections = props.source.sections.value;
  const at = sections.findIndex((section) => section.id === props.source.section.value);
  props.source.select(sections[(at + step + sections.length) % sections.length]!.id);
}

/** Keys from the editor; true when the picker used the key. */
function onKeyDown(event: KeyboardEvent): boolean {
  const count = items.value.length;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (count) active.value = (active.value + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
    return true;
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    moveSection(event.key === "ArrowRight" ? 1 : -1);
    return true;
  }
  if (event.key === "Enter" || event.key === "Tab") {
    const item = items.value[active.value];
    if (item) emit("pick", item);
    return !!item;
  }
  return false;
}

defineExpose({ onKeyDown, activeId: computed(() => (items.value[active.value] ? optionId(active.value) : undefined)) });
</script>

<template>
  <div
    :id="id"
    class="w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-parchment-card shadow-soft"
    role="listbox"
    :aria-label="t('common.mention.picker')"
  >
    <section
      v-if="source.recent.value.length"
      class="border-b border-line p-2"
      role="group"
      :aria-labelledby="`${id}-recent`"
    >
      <h3
        :id="`${id}-recent`"
        class="eyebrow mb-1 px-2 text-ink-3"
      >
        {{ t("common.mention.recent") }}
      </h3>
      <div class="relative flex items-center gap-1">
        <IconButton
          v-if="canLeft"
          icon="ui-chevron-left"
          :label="t('common.mention.recentBack')"
          size="xs"
          class="shrink-0"
          @mousedown.prevent
          @click="slide(-1)"
        />
        <ul
          ref="row"
          role="presentation"
          class="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto"
          @scroll.passive="measure"
          @wheel="onWheel"
        >
          <li
            v-for="(item, index) in source.recent.value"
            :id="optionId(indexOf(item, 0, index))"
            :key="`recent-${item.type}:${item.id}`"
            role="option"
            :aria-selected="active === index"
            class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-2 py-1"
            :class="active === index ? 'bg-primary-soft' : 'hover:bg-parchment-sunk'"
            @mousedown.prevent="emit('pick', item)"
            @mouseenter="active = index"
          >
            <Icon
              :name="item.icon ?? 'ui-link'"
              :size="16"
              class="shrink-0 text-brand"
            />
            <span class="max-w-40 truncate text-heading">{{ item.name }}</span>
          </li>
        </ul>
        <IconButton
          v-if="canRight"
          icon="ui-chevron-right"
          :label="t('common.mention.recentForward')"
          size="xs"
          class="shrink-0"
          @mousedown.prevent
          @click="slide(1)"
        />
      </div>
    </section>

    <section
      class="grid grid-cols-[9.5rem_minmax(0,1fr)]"
      :aria-label="t('common.mention.others')"
    >
      <nav
        class="border-r border-line bg-parchment-sunk/60 p-1.5"
        :aria-label="t('common.mention.sectionsLabel')"
      >
        <h3 class="eyebrow mb-1 px-2 pt-1 text-ink-3">
          {{ t("common.mention.others") }}
        </h3>
        <button
          v-for="section in source.sections.value"
          :key="section.id"
          type="button"
          class="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left"
          :class="section.id === source.section.value ? 'bg-primary-soft font-semibold text-brand' : 'text-ink hover:bg-parchment-card'"
          :aria-pressed="section.id === source.section.value"
          @mousedown.prevent="source.select(section.id)"
        >
          <Icon
            :name="section.icon"
            :size="16"
            class="shrink-0"
          />
          <span class="truncate">{{ section.label }}</span>
        </button>
      </nav>
      <ul
        role="presentation"
        class="max-h-72 overflow-y-auto p-1.5"
        :aria-label="t('common.mention.results')"
      >
        <li
          v-for="(item, index) in source.results.value"
          :id="optionId(indexOf(item, source.recent.value.length, index))"
          :key="`${item.type}:${item.id}`"
          role="option"
          :aria-selected="active === source.recent.value.length + index"
          class="flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5"
          :class="active === source.recent.value.length + index ? 'bg-primary-soft' : 'hover:bg-parchment-sunk'"
          @mousedown.prevent="emit('pick', item)"
          @mouseenter="active = source.recent.value.length + index"
        >
          <Icon
            :name="item.icon ?? 'ui-link'"
            :size="18"
            class="shrink-0 text-brand"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-heading">{{ item.name }}</span>
            <span
              v-if="item.summary"
              class="meta block truncate"
            >{{ item.summary }}</span>
          </span>
          <span
            v-if="item.detail"
            class="meta shrink-0"
          >{{ item.detail }}</span>
        </li>
        <li
          v-if="!source.results.value.length && source.searching.value"
          class="px-2 py-1"
        >
          <SkeletonSwitch loading>
            <template #skeleton>
              <ListSkeleton
                :rows="2"
                no-chip
              />
            </template>
          </SkeletonSwitch>
        </li>
        <li
          v-else-if="!source.results.value.length"
          class="meta px-2 py-3"
          aria-live="polite"
        >
          {{ t("common.mention.empty") }}
        </li>
      </ul>
    </section>
  </div>
</template>

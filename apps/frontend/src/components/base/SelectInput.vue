<script setup lang="ts" generic="T extends string | number">
/**
 * The app's only select: a field with a list in the Questaria style (no native select, its list
 * can't be styled). class/style go to the wrapper, other attributes to the field; `placeholder`
 * shows while no option is chosen.
 * Focus stays on the field, the list is told to screen readers by `aria-activedescendant`. Arrows,
 * Home/End and typed letters move, Enter or Space choose, Esc and Tab close. The list is a popover
 * (top layer) inside the wrapper: no container cuts it, and for overlays a click in it is inside.
 */
import { computed, nextTick, onBeforeUnmount, ref, useAttrs, useId } from "vue";

import GlideMarker from "@/core/motion/GlideMarker.vue";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { withoutClassAndStyle } from "@/core/ui/attrs";

import Icon from "./Icon.vue";
import type { IconName } from "./iconNames";
import type { Option } from "./types";

defineOptions({ inheritAttrs: false });
const model = defineModel<T | "">();
const props = withDefaults(
  defineProps<{ id?: string; options?: Option<T>[]; placeholder?: string; invalid?: boolean; icon?: IconName }>(),
  { options: () => [] },
);
const attrs = useAttrs();
const fieldAttrs = computed(() => withoutClassAndStyle(attrs));

const listLabel = computed(() => attrs["aria-label"] as string | undefined);

const MAX_HEIGHT = 352;
const MIN_HEIGHT = 120;
const EDGE = 8;
const TYPING_PAUSE_MS = 600;

const listId = useId();
const root = ref<HTMLElement>();
const field = ref<HTMLButtonElement>();
const list = ref<HTMLElement>();
const open = ref(false);
/** The option the keyboard or pointer is at. */
const current = ref(-1);
const position = ref<Record<string, string>>({});

const chosenIndex = computed(() => props.options.findIndex((option) => option.value === model.value));
const chosen = computed(() => props.options[chosenIndex.value]);
/** Keeps the field as wide as its longest option, so it doesn't jump with the choice. */
const longest = computed(() =>
  [props.placeholder ?? "", ...props.options.map((option) => option.label)].reduce((a, b) => (String(b).length > String(a).length ? b : a), ""),
);

function place(): void {
  if (!field.value) return;
  const rect = field.value.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom - 4 - EDGE;
  const above = rect.top - 4 - EDGE;
  const wanted = Math.min(MAX_HEIGHT, list.value?.scrollHeight || MAX_HEIGHT);
  const upwards = below < wanted && above > below;
  const width = Math.max(rect.width, list.value?.offsetWidth ?? 0);

  position.value = {
    left: `${Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE))}px`,
    minWidth: `${rect.width}px`,
    maxHeight: `${Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, upwards ? above : below))}px`,
    ...(upwards ? { top: "auto", bottom: `${window.innerHeight - rect.top + 4}px` } : { top: `${rect.bottom + 4}px`, bottom: "auto" }),
  };
}

function scrollToCurrent(): void {
  list.value?.querySelector("[data-current]")?.scrollIntoView?.({ block: "nearest" });
}

/** Called by the list itself, before it moves in: only in the top layer does it have a size. */
function onListMounted(): void {
  list.value?.showPopover?.();
  place();
  void nextTick(scrollToCurrent);
}

function onPointerdown(event: Event): void {
  if (!root.value?.contains(event.target as Node)) close();
}

function onScroll(event: Event): void {
  if (event.target !== list.value) place();
}

function listen(on: boolean): void {
  const change = on ? "addEventListener" : "removeEventListener";
  document[change]("pointerdown", onPointerdown, true);
  document[change]("scroll", onScroll, true);
  window[change]("resize", place);
}

function show(): void {
  if (open.value || field.value?.matches(":disabled")) return;
  current.value = chosenIndex.value >= 0 ? chosenIndex.value : next(-1, 1);
  place();
  open.value = true;
  listen(true);
}

function close(): void {
  if (!open.value) return;
  open.value = false;
  listen(false);
}
onBeforeUnmount(close);

/** Safari doesn't focus a button on click. */
function toggle(): void {
  field.value?.focus();
  if (open.value) close();
  else show();
}

function pick(index: number): void {
  const option = props.options[index];
  if (!option || option.disabled) return;
  close();
  if (option.value !== model.value) model.value = option.value;
}

/** The next option that can be chosen in a direction, else the one it starts from. */
function next(from: number, step: 1 | -1): number {
  for (let index = from + step; index >= 0 && index < props.options.length; index += step) {
    if (!props.options[index]!.disabled) return index;
  }
  return from;
}

function moveTo(index: number): void {
  current.value = index;
  void nextTick(scrollToCurrent);
}

/** A list opening or scrolling under a resting pointer reports a move too, one without distance. */
function pointAt(index: number, event: PointerEvent): void {
  if (!event.movementX && !event.movementY) return;
  if (!props.options[index]?.disabled) current.value = index;
}

let typed = "";
let typedAt = 0;

/** Moves to the next option starting with the typed letters; one letter again goes on to the next. */
function type(letter: string): void {
  const now = Date.now();
  typed = now - typedAt > TYPING_PAUSE_MS ? letter : typed + letter;
  typedAt = now;
  const same = [...typed].every((entry) => entry === typed[0]);
  const text = (same ? typed[0]! : typed).toLocaleLowerCase();
  const start = current.value + (same ? 1 : 0);
  const count = props.options.length;

  for (let step = 0; step < count; step += 1) {
    const index = (Math.max(start, 0) + step) % count;
    const option = props.options[index]!;
    if (!option.disabled && String(option.label).toLocaleLowerCase().startsWith(text)) return moveTo(index);
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey) return;
  const typing = event.key.length === 1 && (event.key !== " " || (typed !== "" && Date.now() - typedAt <= TYPING_PAUSE_MS));

  if (event.key === "Tab") return close();
  if (!open.value) {
    if (!typing && !["ArrowDown", "ArrowUp", " "].includes(event.key)) return;
    event.preventDefault();
    show();
    if (typing) type(event.key);
    return;
  }
  if (event.key === "Escape") close();
  else if (event.key === "Enter" || (event.key === " " && !typing) || (event.key === "ArrowUp" && event.altKey)) pick(current.value);
  else if (event.key === "ArrowDown") moveTo(next(current.value, 1));
  else if (event.key === "ArrowUp") moveTo(next(current.value, -1));
  else if (event.key === "Home") moveTo(next(-1, 1));
  else if (event.key === "End") moveTo(next(props.options.length, -1));
  else if (typing) type(event.key);
  else return;
  event.preventDefault();
  if (event.key === "Enter") event.stopPropagation();
}
</script>

<template>
  <div
    ref="root"
    class="relative"
    :class="attrs.class"
    :style="attrs.style as string"
  >
    <Icon
      v-if="icon"
      :name="icon"
      :size="20"
      class="pointer-events-none absolute top-1/2 left-3 z-1 -translate-y-1/2 text-ink-2"
    />
    <button
      :id="id"
      ref="field"
      v-bind="fieldAttrs"
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="open ? listId : undefined"
      :aria-activedescendant="open && current >= 0 ? `${listId}-${current}` : undefined"
      :aria-invalid="invalid || undefined"
      class="input select-field"
      :class="[!chosen && 'text-ink-3', icon && 'pl-11']"
      @click="toggle"
      @keydown="onKeydown"
      @keyup.space.prevent
      @blur="close"
    >
      <span
        class="select-value"
        :data-longest="longest"
      >{{ chosen?.label ?? placeholder ?? "" }}</span>
      <Icon
        name="ui-chevron-down"
        :size="18"
        class="select-chevron"
      />
    </button>
    <MotionPresence effect="popover">
      <ul
        v-if="open"
        :id="listId"
        ref="list"
        popover="manual"
        role="listbox"
        :aria-label="listLabel"
        :style="position"
        class="select-list"
        @vue:mounted="onListMounted"
        @pointerdown.stop
        @mousedown.prevent
        @click.stop.prevent
      >
        <GlideMarker
          tag="li"
          selector="[data-current]"
          :active="current"
          class="bg-parchment-sunk"
        />
        <li
          v-for="(option, index) in options"
          :id="`${listId}-${index}`"
          :key="option.value"
          role="option"
          :aria-selected="index === chosenIndex"
          :aria-disabled="option.disabled || undefined"
          :data-value="option.value"
          :data-current="index === current || undefined"
          class="select-option"
          @pointermove="pointAt(index, $event)"
          @click="pick(index)"
        >
          <span class="min-w-0 flex-1">{{ option.label }}</span>
          <Icon
            v-if="index === chosenIndex"
            name="ui-check"
            :size="18"
            class="shrink-0 text-gold"
          />
        </li>
      </ul>
    </MotionPresence>
  </div>
</template>

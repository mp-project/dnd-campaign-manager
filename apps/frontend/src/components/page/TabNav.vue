<script setup lang="ts">
/**
 * Tabs. With `to` every tab is a link with its own URL (active when the current path is the
 * tab's path or below it and the address has the tab's query values; the longest path wins, on the
 * same path the tab naming more of the query), without `to` they switch `v-model`.
 * Tabs with `to` also stand in the fan of the mobile bottom bar.
 * `compact` is for half a page (the character sheet), narrower than `plain`.
 * When the tabs don't fit, the strip scrolls horizontally in one line and keeps the active tab in view.
 * A sign on the top right corner marks a tab whose input isn't stored: `unsaved` (changed, not
 * saved yet) or `conflict` (somebody else changed the same meanwhile). Set by hand (`mark`) or,
 * inside a page that calls `provideUnsavedMarks()`, from the section opened on the tab's route.
 * Pointing at the sign or focusing it shows a short explanation; a click (touch) pins it until a
 * second click, Escape, a click elsewhere or scrolling.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import { type RouteLocationRaw, useRoute, useRouter } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import GlideMarker from "@/core/motion/GlideMarker.vue";
import { flowFor } from "@/core/motion/effects";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import { offerPageOptions } from "@/core/ui/pageOptions";
import { useOverlay } from "@/core/ui/overlayStack";
import { type UnsavedMark, useUnsavedMarks } from "@/core/ui/unsavedMarks";

/** `fanIcon`: its sign in the bottom bar's fan where the tab itself shows none. */
export type TabItem = { id: string; label: string; icon?: IconName; fanIcon?: IconName; to?: RouteLocationRaw; mark?: UnsavedMark };

const model = defineModel<string>();
const props = withDefaults(defineProps<{ tabs: TabItem[]; label: string; variant?: "boxed" | "plain" | "compact" }>(), {
  variant: "boxed",
});
const route = useRoute();
const router = useRouter();
const { t } = useAppI18n();
const marks = useUnsavedMarks();
const reducedMotion = useReducedMotion();
const uid = useId();

function markOf(tab: TabItem): UnsavedMark | null {
  if (tab.mark) return tab.mark;
  if (!marks || !tab.to) return null;
  const name = router.resolve(tab.to).name;
  return typeof name === "string" ? marks.markOf(name) : null;
}

const MARKS = {
  unsaved: { icon: "aktion-bearbeiten", label: "common.unsaved.mark.unsaved", text: "common.unsaved.mark.unsavedText" },
  conflict: { icon: "ui-alert", label: "common.unsaved.mark.conflict", text: "common.unsaved.mark.conflictText" },
} as const;

const activeId = computed(() => {
  let best: { id: string; length: number; query: number } | null = null;
  for (const tab of props.tabs) {
    if (!tab.to) continue;
    const target = router.resolve(tab.to);
    const path = target.path.replace(/\/$/, "");
    const query = Object.entries(target.query);
    const hit =
      (route.path === path || route.path === `${path}/` || route.path.startsWith(`${path}/`)) &&
      query.every(([key, value]) => route.query[key] === value);
    const better = !best || path.length > best.length || (path.length === best.length && query.length > best.query);
    if (hit && better) best = { id: tab.id, length: path.length, query: query.length };
  }
  return best?.id ?? model.value;
});

// A tab out of view (a narrow window, many tabs) is scrolled into the strip, without moving the page.
const strip = ref<HTMLElement>();
const tabEls = new Map<string, HTMLElement>();
function setTab(id: string, element: unknown): void {
  if (element instanceof HTMLElement) tabEls.set(id, element);
  else tabEls.delete(id);
}
async function revealActive(): Promise<void> {
  await nextTick();
  const list = strip.value;
  const tab = activeId.value ? tabEls.get(activeId.value) : undefined;
  if (!list || !tab) return;
  const margin = 16;
  const listBox = list.getBoundingClientRect();
  const tabBox = tab.getBoundingClientRect();
  if (tabBox.right > listBox.right) list.scrollLeft += tabBox.right - listBox.right + margin;
  else if (tabBox.left < listBox.left) list.scrollLeft -= listBox.left - tabBox.left + margin;
}
watch(activeId, () => void revealActive());

const root = ref<HTMLElement>();
watch(
  activeId,
  (id, before) => {
    const at = (wanted: string | undefined) => props.tabs.findIndex((tab) => tab.id === wanted);
    if (!root.value || at(id) < 0 || at(before) < 0) return;
    const panels: Element[] = [];
    for (let next = root.value.nextElementSibling; next; next = next.nextElementSibling) panels.push(next);
    flowFor("tab")?.tab(panels, at(id) > at(before) ? 1 : -1);
  },
  { flush: "post" },
);
/** Chosen from the fan, the tabs may lie below what is in view: the page then scrolls to them. */
async function bringIntoView(): Promise<void> {
  await nextTick();
  const top = root.value?.getBoundingClientRect().top ?? 0;
  if (top > window.innerHeight / 2 || top < 0) root.value?.scrollIntoView({ block: "start", behavior: reducedMotion.value ? "auto" : "smooth" });
}
offerPageOptions("section", () =>
  props.tabs.flatMap((tab) =>
    tab.to
      ? [{ id: tab.id, label: tab.label, icon: tab.icon ?? tab.fanIcon, to: tab.to, active: tab.id === activeId.value, action: () => void bringIntoView() }]
      : [],
  ),
);

onMounted(() => {
  void revealActive();
  // The web font widens the tabs once it has loaded: measure again then.
  void document.fonts?.ready.then(revealActive);
});

// The explanation of one sign: lies over the page (the strip scrolls and would clip it).
const tip = ref<{ id: string; mark: UnsavedMark; pinned: boolean } | null>(null);
const tipEl = ref<HTMLElement>();
const position = ref({ top: 0, left: 0 });
const signs = new Map<string, HTMLElement>();
const describedBy = (id: string) => `${uid}-mark-${id}`;

async function show(tab: TabItem, pinned: boolean): Promise<void> {
  const mark = markOf(tab);
  const sign = signs.get(tab.id);
  if (!mark || !sign) return;
  tip.value = { id: tab.id, mark, pinned };
  const box = sign.getBoundingClientRect();
  position.value = { top: box.bottom + 6, left: box.right };
  await nextTick();
  // Right edge under the sign, kept inside the window.
  const width = tipEl.value?.offsetWidth ?? 0;
  const margin = 12;
  position.value = {
    top: box.bottom + 6,
    left: Math.max(margin, Math.min(box.right - width, window.innerWidth - width - margin)),
  };
}

function hide(): void {
  tip.value = null;
}

function hover(tab: TabItem, entering: boolean): void {
  if (tip.value?.pinned) return;
  if (entering) void show(tab, false);
  else if (tip.value?.id === tab.id) hide();
}

function toggle(tab: TabItem): void {
  if (tip.value?.id === tab.id && tip.value.pinned) hide();
  else void show(tab, true);
}

function onOutside(event: Event): void {
  const target = event.target as Node | null;
  if (!tip.value || !target) return;
  if (tipEl.value?.contains(target) || signs.get(tip.value.id)?.contains(target)) return;
  hide();
}
onMounted(() => {
  document.addEventListener("pointerdown", onOutside, true);
  // The sign moves away under the explanation: close it instead of following.
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onOutside, true);
  window.removeEventListener("scroll", hide, true);
  window.removeEventListener("resize", hide);
});
useOverlay({ element: () => tipEl.value, onEscape: hide, modal: false, open: () => !!tip.value });

function setSign(id: string, element: unknown): void {
  if (element instanceof HTMLElement) signs.set(id, element);
  else signs.delete(id);
}
</script>

<template>
  <div
    ref="root"
    class="mb-5 min-w-0 border-b border-gold/60 md:mb-6"
  >
    <div
      ref="strip"
      role="tablist"
      :aria-label="label"
      class="no-scrollbar relative -mt-2.5 flex overflow-x-auto pt-2.5 pr-2.5 pb-2 [contain:inline-size] md:pb-3"
      :class="variant === 'compact' ? 'gap-1' : 'gap-3'"
    >
      <GlideMarker
        class="rounded-control bg-primary shadow-primary"
        selector=".tab.is-active"
        :active="activeId"
      />
      <span
        v-for="tab in tabs"
        :key="tab.id"
        :ref="(element) => setTab(tab.id, element)"
        role="presentation"
        class="relative shrink-0"
      >
        <RouterLink
          v-if="tab.to"
          :to="tab.to"
          role="tab"
          :aria-selected="activeId === tab.id"
          :class="['tab', `tab-${variant}`, { 'is-active': activeId === tab.id }]"
        >
          <Icon
            v-if="tab.icon"
            :name="tab.icon"
            :size="20"
          />{{ tab.label }}<span
            v-if="markOf(tab)"
            class="sr-only"
          > ({{ t(MARKS[markOf(tab)!].label) }})</span>
        </RouterLink>
        <button
          v-else
          type="button"
          role="tab"
          :aria-selected="activeId === tab.id"
          :class="['tab', `tab-${variant}`, { 'is-active': activeId === tab.id }]"
          @click="model = tab.id"
        >
          <Icon
            v-if="tab.icon"
            :name="tab.icon"
            :size="20"
          />{{ tab.label }}<span
            v-if="markOf(tab)"
            class="sr-only"
          > ({{ t(MARKS[markOf(tab)!].label) }})</span>
        </button>
        <button
          v-if="markOf(tab)"
          :ref="(element) => setSign(tab.id, element)"
          type="button"
          :class="['tab-sign', `tab-sign-${markOf(tab)}`]"
          :aria-label="t(MARKS[markOf(tab)!].label)"
          :aria-describedby="describedBy(tab.id)"
          :aria-expanded="tip?.id === tab.id"
          data-track="tabs.unsavedMark"
          @mouseenter="hover(tab, true)"
          @mouseleave="hover(tab, false)"
          @focus="hover(tab, true)"
          @blur="hover(tab, false)"
          @click="toggle(tab)"
        >
          <Icon
            :name="MARKS[markOf(tab)!].icon"
            :size="16"
          />
          <span
            :id="describedBy(tab.id)"
            class="sr-only"
          >{{ t(MARKS[markOf(tab)!].text) }}</span>
        </button>
      </span>
    </div>
    <!-- Seen only: screen readers get the same text with the sign (aria-describedby). -->
    <Teleport to="body">
      <p
        v-if="tip"
        ref="tipEl"
        class="tab-tip"
        aria-hidden="true"
        :style="{ top: `${position.top}px`, left: `${position.left}px` }"
      >
        <strong class="block text-heading">{{ t(MARKS[tip.mark].label) }}</strong>
        {{ t(MARKS[tip.mark].text) }}
      </p>
    </Teleport>
  </div>
</template>

<style scoped>
.tab {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 0 20px;
  white-space: nowrap;
  font-size: 1.03125rem;
  color: var(--color-ink);
  border-radius: var(--radius-control);
}
.tab-boxed {
  border: 1px solid var(--color-line);
  background: var(--color-parchment-card);
  min-width: max-content;
}
.tab-boxed:hover {
  background: var(--color-parchment-sunk);
}
.tab-plain {
  padding: 0 14px;
}
.tab-compact {
  min-height: 44px;
  padding: 0 10px;
  font-size: 1rem;
}
.tab.is-active {
  background: var(--color-primary);
  color: var(--color-parchment-card);
  border-color: var(--color-primary);
  box-shadow: var(--shadow-primary);
}
[data-glide] .tab {
  transition: color var(--motion-duration-base) var(--motion-ease-standard);
}
[data-glide] .tab.is-active {
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
/* The sign sits on the tab's top right corner; its 24 px get a 44 px touch area. */
.tab-sign {
  position: absolute;
  top: -10px;
  right: -10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 9999px;
  border: 1px solid var(--color-parchment-card);
  box-shadow: var(--shadow-soft);
  color: var(--color-parchment-card);
  cursor: help;
}
.tab-sign::after {
  content: "";
  position: absolute;
  inset: -10px;
}
.tab-sign-unsaved {
  background: var(--color-primary);
}
.tab-sign-conflict {
  background: var(--color-conflict);
}
.tab-tip {
  position: fixed;
  z-index: 60;
  width: min(18rem, calc(100vw - 1.5rem));
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-card);
  background: var(--color-parchment-card);
  box-shadow: var(--shadow-soft);
  color: var(--color-ink-2);
  font-size: 0.875rem;
  line-height: 1.45;
}
@media (min-width: 768px) {
  .tab-boxed {
    padding: 0 26px;
  }
}
</style>

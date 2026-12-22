<script setup lang="ts">
/**
 * A guide's contents on wide screens: a ribbon hanging at the window's right edge like a bookmark; pointing at it or
 * clicking it slides the list of sections in beside it, the one being read marked. Pointing opens it for as long as
 * the pointer stays, a click keeps it open until a section is chosen, a click beside it or Escape. Which section is
 * being read follows the page's scrolling (a passive listener, one measurement per frame), since no CSS can tell.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

const props = defineProps<{ sections: readonly { id: string; text: string }[]; article: string }>();

const { t } = useAppI18n();
const hovered = ref(false);
const pinned = ref(false);
const current = ref<string | null>(null);
const root = ref<HTMLElement | null>(null);
const open = computed(() => hovered.value || pinned.value);

let frame = 0;
function measure(): void {
  frame = 0;
  const line = window.innerHeight * 0.3;
  let reading: string | null = null;
  for (const section of props.sections) {
    const heading = document.getElementById(section.id);
    if (heading && heading.getBoundingClientRect().top <= line) reading = section.id;
  }
  current.value = reading;
}
function onScroll(): void {
  if (!frame) frame = requestAnimationFrame(measure);
}
function onPointerDown(event: PointerEvent): void {
  if (pinned.value && !root.value?.contains(event.target as Node)) pinned.value = false;
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape" || !open.value) return;
  pinned.value = false;
  hovered.value = false;
}
function choose(): void {
  pinned.value = false;
  hovered.value = false;
}

onMounted(() => {
  measure();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("keydown", onKeydown);
});
onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame);
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("pointerdown", onPointerDown);
  window.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <div
    ref="root"
    class="bookmark fixed right-0 z-30 hidden items-start lg:flex"
    :class="{ 'is-open': open }"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
  >
    <button
      type="button"
      class="bookmark-ribbon"
      :aria-expanded="open"
      aria-controls="article-bookmark"
      :aria-label="t(open ? 'guides.articlePage.bookmark.close' : 'guides.articlePage.bookmark.open')"
      data-track="articles.bookmark"
      :data-track-detail="article"
      @click="pinned = !pinned"
    >
      <Icon
        name="ui-scroll"
        :size="20"
      />
    </button>
    <nav
      id="article-bookmark"
      class="bookmark-panel"
      :aria-label="t('guides.articlePage.contents')"
      :inert="!open"
    >
      <p class="eyebrow text-brand">
        {{ t("guides.articlePage.contents") }}
      </p>
      <ol class="mt-2 flex flex-col">
        <li
          v-for="(section, index) in sections"
          :key="section.id"
        >
          <RouterLink
            data-track="articles.bookmark.section"
            :data-track-detail="article"
            :to="{ hash: `#${section.id}` }"
            class="bookmark-link"
            :aria-current="section.id === current ? 'location' : undefined"
            @click="choose"
          >
            <span class="num w-5 shrink-0 text-ink-3">{{ index + 1 }}</span>
            <span>{{ section.text }}</span>
          </RouterLink>
        </li>
      </ol>
    </nav>
  </div>
</template>

<style scoped>
.bookmark {
  top: 9rem;
  transform: translateX(calc(100% - 2.75rem));
  transition: transform var(--motion-duration-slow) var(--motion-ease-out);
}
.bookmark.is-open {
  transform: none;
}

/* A ribbon with a notched end, pointing into the page. */
.bookmark-ribbon {
  display: flex;
  height: 4.5rem;
  width: 2.75rem;
  flex: none;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  padding-left: 0.375rem;
  margin-top: 1rem;
  background: var(--color-brand);
  color: var(--color-gold-light);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%, 0.625rem 50%);
  filter: drop-shadow(0 2px 4px color-mix(in srgb, var(--color-navy-950) 30%, transparent));
  opacity: 0.85;
  transition: opacity var(--motion-duration-base) var(--motion-ease-standard);
}
.bookmark-ribbon:hover,
.bookmark.is-open .bookmark-ribbon {
  opacity: 1;
}
.bookmark-ribbon:focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 2px;
}

.bookmark-panel {
  width: 18rem;
  max-height: calc(100dvh - 12rem);
  overflow-y: auto;
  padding: 1rem 1rem 1rem 1.25rem;
  border: 1px solid var(--color-gold);
  border-right: none;
  border-radius: var(--radius-card) 0 0 var(--radius-card);
  background: var(--color-parchment-card);
  box-shadow: var(--shadow-drawer);
}

.bookmark-link {
  display: flex;
  min-height: 2.25rem;
  align-items: baseline;
  gap: 0.5rem;
  padding: 0.375rem 0.5rem 0.375rem 0.625rem;
  border-left: 2px solid transparent;
  font-size: 0.9375rem;
  line-height: 1.35;
  color: var(--color-ink-2);
}
.bookmark-link:hover {
  color: var(--color-brand);
}
.bookmark-link[aria-current] {
  border-left-color: var(--color-brand);
  font-weight: 600;
  color: var(--color-heading);
}

:root[data-reduced-motion] .bookmark,
:root[data-reduced-motion] .bookmark-ribbon {
  transition: none;
}
</style>

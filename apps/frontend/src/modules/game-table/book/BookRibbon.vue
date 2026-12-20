<script setup lang="ts">
/**
 * The bookmark behind the book, its chapters as icons. Pointed at, focused or tapped it slides
 * further out, as far as there is room, swings a little to the left and shows the names. Pointing at
 * a chapter already loads it.
 */
import { onBeforeUnmount, ref, watch } from "vue";

import { useAppI18n } from "@/core/i18n";
import { gsap } from "@/core/motion/gsap";
import { useGsap } from "@/core/motion/useGsap";

import { type ChapterId, TABLE_CHAPTERS, type TableChapters } from "../chapters";
import ChapterIcon from "../components/ChapterIcon.vue";

const props = defineProps<{ chapters: TableChapters }>();

// i18n-dynamic: game-table.chapters.*
const { t } = useAppI18n();
const SLIDE = 96;
const ribbon = ref<HTMLElement>();
const out = ref(false);
let still = false;
let closing: ReturnType<typeof setTimeout> | undefined;

useGsap(ribbon, ({ reduced }) => {
  still = reduced;
  return () => gsap.killTweensOf(ribbon.value!);
});

watch(out, (isOut) => {
  const element = ribbon.value;
  if (!element) return;
  const room = element.offsetLeft + (element.offsetParent?.getBoundingClientRect().left ?? 0) - (element.closest("[data-book-room]")?.getBoundingClientRect().left ?? 0);
  const x = isOut ? -Math.max(0, Math.min(SLIDE, room - 6)) : 0;
  gsap.killTweensOf(element);
  if (still) {
    gsap.set(element, { x, rotation: 0 });
    return;
  }
  gsap.to(element, { x, duration: isOut ? 0.55 : 0.4, ease: isOut ? "back.out(1.7)" : "power2.inOut" });
  if (isOut) gsap.timeline().to(element, { rotation: -3, duration: 0.22, ease: "power2.out" }).to(element, { rotation: -0.8, duration: 1.1, ease: "elastic.out(1.1, 0.35)" });
  else gsap.to(element, { rotation: 0, duration: 0.4, ease: "power2.out" });
});

function leave(event: PointerEvent): void {
  if (event.pointerType === "mouse" && !ribbon.value?.querySelector(":focus-visible")) out.value = false;
}
function blur(event: FocusEvent): void {
  if (!ribbon.value?.contains(event.relatedTarget as Node | null)) out.value = false;
}
function choose(id: ChapterId): void {
  out.value = true;
  void props.chapters.open(id);
  clearTimeout(closing);
  if (window.matchMedia("(hover: none)").matches) closing = setTimeout(() => (out.value = false), 1600);
}
onBeforeUnmount(() => clearTimeout(closing));
</script>

<template>
  <nav
    ref="ribbon"
    class="ribbon absolute top-[7%] -left-17 w-64 text-parchment"
    :aria-label="t('game-table.chapters.label')"
    @pointerenter="out = true"
    @pointerleave="leave"
    @focusin="out = true"
    @focusout="blur"
  >
    <ul class="ribbon-cloth grid gap-1 py-5 pr-4 pl-4.5">
      <li
        v-for="chapter in TABLE_CHAPTERS"
        :key="chapter.id"
      >
        <button
          type="button"
          class="chapter relative flex min-h-12 w-full items-center gap-2.5 rounded-control px-1.5 text-left text-[0.9375rem] font-semibold"
          :class="chapters.wanted.value === chapter.id && 'is-open text-gold-light'"
          :aria-current="chapters.current.value === chapter.id ? 'page' : undefined"
          :aria-busy="chapters.status[chapter.id] === 'loading' || undefined"
          :data-track="`game-table.chapter.${chapter.id}`"
          @pointerenter="chapters.prepare(chapter.id)"
          @focus="chapters.prepare(chapter.id)"
          @click="choose(chapter.id)"
        >
          <svg
            class="chapter-rim pointer-events-none absolute inset-0 size-full"
            aria-hidden="true"
          ><rect
            x="1"
            y="1"
            rx="5"
            pathLength="1"
          /></svg>
          <ChapterIcon
            :icon="chapter.icon"
            :status="chapters.status[chapter.id]"
          />{{ t(`game-table.chapters.${chapter.id}`) }}
        </button>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.ribbon {
  filter: drop-shadow(-4px 6px 10px color-mix(in srgb, var(--color-navy-950) 60%, transparent));
  transform-origin: 80% 50%;
}
.ribbon-cloth {
  background:
    repeating-linear-gradient(0deg, color-mix(in srgb, var(--color-navy-950) 12%, transparent) 0 1px, transparent 1px 4px),
    linear-gradient(90deg, var(--color-primary), var(--color-brand) 30%, var(--color-primary) 75%, var(--color-primary-pressed));
  clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%, 12px 50%);
}
.ribbon-cloth::before,
.ribbon-cloth::after {
  position: absolute;
  right: 0;
  left: 0;
  border-top: 1px dashed var(--color-gold);
  content: "";
}
.ribbon-cloth::before {
  top: 7px;
}
.ribbon-cloth::after {
  bottom: 7px;
}
/* A golden rim runs around the chapter pointed at once and stays. */
.chapter-rim rect {
  width: calc(100% - 2px);
  height: calc(100% - 2px);
  fill: none;
  stroke: var(--color-gold-light);
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  stroke-width: 1.5;
  opacity: 0;
  transition:
    stroke-dashoffset 520ms var(--motion-ease-in-out),
    opacity 120ms ease;
}
.chapter:is(:hover, :focus-visible) .chapter-rim rect {
  stroke-dashoffset: 0;
  opacity: 1;
}
:root[data-reduced-motion] .chapter-rim rect {
  transition: none;
}
.is-open {
  background: color-mix(in srgb, var(--color-navy-950) 35%, transparent);
  box-shadow: inset 2px 0 0 var(--color-gold-light);
}
</style>

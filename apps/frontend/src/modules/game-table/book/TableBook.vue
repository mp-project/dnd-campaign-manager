<script setup lang="ts">
/**
 * The game table as an open book on a table: the chapter's content over two pages (one where the
 * room is small), the bookmark with the chapters behind it on the left, the index flags on the
 * right. What doesn't fit goes on overleaf: turned with the corners, Page Up/Down, the arrow keys or
 * the mouse wheel; focus moves to its page. A new chapter or scene turns a leaf too, and so does a
 * player's character, opened with its bookmark at the top: it lies over both pages (slot `character`), the chapter
 * stays below where it was. Bound like a real book: leather cover, the stack of pages on both sides as
 * thick as what was read and what is left of the chapter, pages curving into the fold, running heads.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";
import type { gsap } from "@/core/motion/gsap";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import { pictureOf } from "@/core/motion/stillPicture";

import { TABLE_CHAPTERS, type TableChapters } from "../chapters";
import type { TableReference } from "../references";
import type { TableCharacters } from "../tableCharacters";
import BookCharacters from "./BookCharacters.vue";
import BookFlags from "./BookFlags.vue";
import BookRibbon from "./BookRibbon.vue";
import { turnLeaf } from "./turnLeaf";
import { usePagedFlow } from "./usePagedFlow";

const props = defineProps<{
  chapters: TableChapters;
  references: readonly TableReference[];
  campaignId: string;
  characters: TableCharacters;
  /** The visit being played; another one starts on its first page. */
  visitId: string | null;
  /** Running heads: the left page names the book (the session), the right one what is open. */
  heads: { verso: string; recto: string };
}>();
defineSlots<{ default(): unknown; character(props: { double: boolean }): unknown }>();

const { t } = useAppI18n();
const reduced = useReducedMotion();
const stage = useTemplateRef<HTMLElement>("stage");
const paper = useTemplateRef<HTMLElement>("paper");
const viewport = ref<HTMLElement>();
const flow = ref<HTMLElement>();
const end = ref<HTMLElement>();
const { perSpread, spread, pages, spreads, show, measure, spreadOfElement } = usePagedFlow(viewport, flow, end);

let running: gsap.core.Timeline | null = null;
const finish = () => {
  running?.progress(1);
  running = null;
};

/** `before` is the book as it was; the leaf turns to how it is now. */
function play(before: HTMLElement | null, forward: boolean): void {
  if (before && stage.value && paper.value) running = turnLeaf(stage.value, before, paper.value, { forward, perSpread: perSpread.value });
}
function picture(): HTMLElement | null {
  finish();
  return reduced.value || !paper.value ? null : pictureOf(paper.value);
}

const openCharacter = computed(() => props.characters.open.value?.id ?? null);

function turnTo(next: number): void {
  if (openCharacter.value || next < 0 || next >= spreads.value || next === spread.value) return;
  const forward = next > spread.value;
  const before = picture();
  show(next);
  void nextTick(() => play(before, forward));
}

const placeOf = (id: string) => props.characters.entries.value.findIndex((entry) => entry.id === id);
const orderOf = (id: string) => TABLE_CHAPTERS.findIndex((chapter) => chapter.id === id);
watch(
  () => [props.chapters.current.value, props.visitId, openCharacter.value] as const,
  async ([chapter, visit, character], [chapterBefore, visitBefore, characterBefore]) => {
    const chapterTurns = chapter !== chapterBefore || (visit !== visitBefore && chapter === "scene");
    if (!chapterTurns && character === characterBefore) return;
    /** A scene changing below the open character shows once the character is closed. */
    const hidden = character !== null && character === characterBefore;
    const before = hidden ? null : picture();
    await nextTick();
    if (chapterTurns) {
      show(0);
      measure();
    }
    if (character === characterBefore) play(before, orderOf(chapter) >= orderOf(chapterBefore));
    else play(before, character !== null && (characterBefore === null || placeOf(character) > placeOf(characterBefore)));
  },
);

function focusPage(event: FocusEvent): void {
  if (flow.value) turnTo(spreadOfElement(event.target as Element));
}

const usable = () => !!stage.value && !stage.value.closest("[inert]");
function onKey(event: KeyboardEvent): void {
  const target = event.target as HTMLElement;
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !usable()) return;
  if (target !== document.body && !stage.value!.contains(target)) return;
  if (target.closest("input, textarea, select, [contenteditable=true], [role=radiogroup], [role=combobox], [role=slider]")) return;
  const by = { PageDown: 1, ArrowRight: 1, PageUp: -1, ArrowLeft: -1 }[event.key];
  if (!by) return;
  event.preventDefault();
  turnTo(spread.value + by);
}

let pushed = 0;
let restUntil = 0;
/** One turn per push of the wheel; the run-out of a touchpad doesn't turn on. */
function onWheel(event: WheelEvent): void {
  if (event.ctrlKey || event.timeStamp < restUntil) return;
  pushed += event.deltaY;
  if (Math.abs(pushed) < 60) return;
  turnTo(spread.value + Math.sign(pushed));
  pushed = 0;
  restUntil = event.timeStamp + 900;
}

const size = ref({ height: 0, width: 0 });
const sized = new ResizeObserver(([entry]) => (size.value = { height: entry!.contentRect.height, width: entry!.contentRect.width }));
onMounted(() => {
  window.addEventListener("keydown", onKey);
  if (stage.value) sized.observe(stage.value);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  sized.disconnect();
  finish();
});

const numbers = computed(() => Array.from({ length: perSpread.value }, (_, index) => spread.value * perSpread.value + index + 1));
const runningHeads = computed(() => (perSpread.value === 2 ? [props.heads.verso, props.heads.recto] : [props.heads.recto]));
/** How much of the chapter lies on either side, as a share of the thickest stack. */
const stacks = computed(() => {
  const read = spreads.value > 1 ? spread.value / (spreads.value - 1) : 0.5;
  return { left: 0.3 + 0.7 * read, right: 0.3 + 0.7 * (1 - read) };
});
</script>

<template>
  <div
    class="table-top @container h-full"
    data-book-room
  >
    <div
      class="book-place mx-auto flex h-full max-w-[100rem] items-center pr-12 pb-5 pl-22 @6xl:pb-7 @6xl:pl-42"
      :class="characters.entries.value.length ? 'pt-16' : 'pt-5 @6xl:pt-7'"
    >
      <div class="relative h-full max-h-[64rem] w-full">
        <BookRibbon :chapters="chapters" />
        <div
          class="cover absolute -inset-x-4 -inset-y-3"
          aria-hidden="true"
        />
        <div
          class="stack stack-left absolute"
          :style="{ '--fill': stacks.left }"
          aria-hidden="true"
        />
        <div
          class="stack stack-right absolute"
          :style="{ '--fill': stacks.right }"
          aria-hidden="true"
        />
        <div
          ref="stage"
          class="relative h-full"
          @wheel.passive="onWheel"
        >
          <div
            ref="paper"
            class="paper parchment on-parchment relative h-full"
            :class="perSpread === 2 ? 'is-double' : 'is-single'"
          >
            <span
              v-for="number in numbers"
              :key="number"
              class="page-frame pointer-events-none absolute inset-y-3"
              :style="{ left: `calc(${((number - 1) % perSpread) * (100 / perSpread)}% + 0.75rem)`, width: `calc(${100 / perSpread}% - 1.5rem)` }"
              aria-hidden="true"
            />
            <p
              v-show="!openCharacter"
              class="running-heads pointer-events-none absolute inset-x-0 top-4 flex"
              aria-hidden="true"
            >
              <span
                v-for="(head, index) in runningHeads"
                :key="index"
                class="min-w-0 flex-1 truncate px-14 text-center"
              >{{ head }}</span>
            </p>
            <div
              ref="viewport"
              class="absolute inset-x-0 top-11 bottom-15 overflow-clip"
              :class="openCharacter && 'invisible'"
            >
              <div
                ref="flow"
                class="flow absolute inset-x-10 inset-y-0"
                @focusin="focusPage"
              >
                <slot />
                <span
                  ref="end"
                  class="block"
                  aria-hidden="true"
                />
              </div>
            </div>
            <div
              v-if="openCharacter"
              :key="openCharacter"
              class="absolute inset-x-0 top-8 bottom-7"
              :class="perSpread === 1 && 'scroll-thin-light overflow-x-hidden overflow-y-auto px-10'"
            >
              <slot
                name="character"
                :double="perSpread === 2"
              />
            </div>
            <div
              v-show="!openCharacter"
              class="absolute inset-x-7 bottom-4 flex h-10 items-center justify-between"
            >
              <IconButton
                icon="ui-chevron-left"
                size="md"
                :label="t('game-table.book.back')"
                :class="spread === 0 && 'invisible'"
                @click="turnTo(spread - 1)"
              />
              <p
                class="num meta flex flex-1 justify-around"
                aria-hidden="true"
              >
                <span
                  v-for="number in numbers"
                  :key="number"
                  class="folio"
                  :class="number > pages && 'invisible'"
                >{{ number }}</span>
              </p>
              <span
                class="sr-only"
                aria-live="polite"
              ><template v-if="spreads > 1">{{ t("game-table.book.spread", { spread: spread + 1, spreads }) }}</template></span>
              <IconButton
                icon="ui-chevron-right"
                size="md"
                :label="t('game-table.book.on')"
                :class="[spread >= spreads - 1 && 'invisible', 'turn-on']"
                @click="turnTo(spread + 1)"
              />
            </div>
          </div>
        </div>
        <BookCharacters
          :campaign-id="campaignId"
          :characters="characters"
          :width="size.width"
        />
        <BookFlags
          :references="references"
          :height="size.height"
          :width="size.width"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.table-top {
  background:
    radial-gradient(ellipse at 50% 35%, color-mix(in srgb, var(--color-earth) 55%, transparent), transparent 70%),
    repeating-linear-gradient(92deg, color-mix(in srgb, var(--color-earth) 12%, transparent) 0 2px, transparent 2px 9px),
    var(--color-navy-950);
}
/* Leather over boards: grain, a light from above, a tooled gold line, the boards' thickness and its shadow on the table. */
.cover {
  border-radius: 0.875rem;
  background:
    var(--leather-grain),
    radial-gradient(ellipse 70% 60% at 50% 0, color-mix(in srgb, var(--color-primary-hover) 70%, transparent), transparent),
    linear-gradient(
      90deg,
      var(--color-primary-pressed),
      var(--color-primary) 4%,
      var(--color-primary) 46%,
      var(--color-navy-950) 50%,
      var(--color-primary) 54%,
      var(--color-primary) 96%,
      var(--color-primary-pressed)
    );
  outline: 1px solid color-mix(in srgb, var(--color-gold) 70%, transparent);
  outline-offset: -0.375rem;
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--color-gold-light) 35%, transparent),
    0 0.1875rem 0 var(--color-primary-pressed),
    0 0.3125rem 0 var(--color-navy-950),
    0 0.5rem 0.75rem color-mix(in srgb, var(--color-navy-950) 60%, transparent),
    0 1.75rem 3.5rem color-mix(in srgb, var(--color-navy-950) 80%, transparent);
}
/* The pages below the open ones, as many as were read (left) and are left (right). */
.stack {
  --stack: 0.75rem;
  top: 0.25rem;
  bottom: -0.1875rem;
  width: var(--stack);
  border-radius: 0.25rem;
  background:
    linear-gradient(180deg, transparent 80%, color-mix(in srgb, var(--color-earth) 25%, transparent)),
    repeating-linear-gradient(90deg, var(--color-sepia) 0 1px, var(--color-parchment-sunk) 1px 2.5px);
  transition: transform 0.8s ease-in-out;
}
.stack-left {
  left: calc(-1 * var(--stack) + 0.125rem);
  transform: scaleX(var(--fill));
  transform-origin: right center;
}
.stack-right {
  right: calc(-1 * var(--stack) + 0.125rem);
  transform: scaleX(var(--fill));
  transform-origin: left center;
}
:root[data-reduced-motion] .stack {
  transition: none;
}
.paper {
  border-radius: 0.25rem;
  background-image: var(--paper-fibre), radial-gradient(ellipse at 30% 20%, var(--parchment-glow), transparent 60%), var(--parchment-noise);
}
/* Where the pages dip into the fold, the cover shows above and below. */
.paper.is-double {
  mask:
    radial-gradient(ellipse 2.5% 0.3rem at 50% 0, transparent 97%, black) top / 100% 51% no-repeat,
    radial-gradient(ellipse 2.5% 0.3rem at 50% 100%, transparent 97%, black) bottom / 100% 50% no-repeat;
}
/* Corner ornaments: the double frame, shown only at the corners. */
.page-frame {
  --arm: 2rem;
  border: 1px solid var(--color-gold);
  outline: 1px solid color-mix(in srgb, var(--color-gold-soft) 80%, transparent);
  outline-offset: -4px;
  mask: conic-gradient(at var(--arm) var(--arm), transparent 75%, black 0) 0 0 / calc(100% - var(--arm)) calc(100% - var(--arm));
}
.running-heads {
  color: var(--color-ink-3);
  font-size: 0.75rem;
  font-variant: small-caps;
  letter-spacing: 0.08em;
}
.folio {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
.folio::before,
.folio::after {
  width: 1.25rem;
  height: 1px;
  background: var(--color-gold-soft);
  content: "";
}
/* Light from above, edges a little darker with age, the pages curving down to the stack and up out of the fold. */
.paper::before {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  content: "";
  box-shadow:
    inset 0 0 2.5rem color-mix(in srgb, var(--color-earth) 14%, transparent),
    inset 0 0 0.375rem color-mix(in srgb, var(--color-earth) 18%, transparent);
}
.is-double::before {
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--color-parchment-card) 40%, transparent), transparent 20%, transparent 85%, color-mix(in srgb, var(--color-earth) 6%, transparent)),
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-earth) 16%, transparent),
      transparent 2.5%,
      transparent 36%,
      color-mix(in srgb, var(--color-parchment-card) 55%, transparent) 43%,
      color-mix(in srgb, var(--color-earth) 12%, transparent) 47.5%,
      color-mix(in srgb, var(--color-earth) 50%, transparent) 50%,
      color-mix(in srgb, var(--color-earth) 12%, transparent) 52.5%,
      color-mix(in srgb, var(--color-parchment-card) 55%, transparent) 57%,
      transparent 64%,
      transparent 97.5%,
      color-mix(in srgb, var(--color-earth) 16%, transparent)
    );
}
.is-single::before {
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--color-parchment-card) 40%, transparent), transparent 20%, transparent 85%, color-mix(in srgb, var(--color-earth) 6%, transparent)),
    linear-gradient(90deg, color-mix(in srgb, var(--color-earth) 40%, transparent), transparent 5%, transparent 97%, color-mix(in srgb, var(--color-earth) 14%, transparent));
}
.flow {
  column-fill: auto;
}
/* Pages break between blocks, which grids and size containers don't allow in every browser. */
.flow :deep(.\@container) {
  container-type: normal;
}
.flow :deep(:is(.flow-block, section, ul).grid) {
  display: block;
}
.flow :deep(:is(.flow-block, section, ul).grid > * + *) {
  margin-top: 0.625rem;
}
.flow :deep(.flow-block.grid > * + *) {
  margin-top: 1.375rem;
}
.flow :deep(:is(li, header, .card, .flow-whole)) {
  break-inside: avoid;
}
.flow :deep(:is(h1, h2, h3, .label, .flow-head)) {
  break-after: avoid;
}
.flow :deep(p) {
  orphans: 3;
  widows: 3;
}
.flow :deep(.read-aloud) {
  box-decoration-break: clone;
}
/* Printed, not filled in: boxes become ink lines on the paper, buttons framed in gold, read-aloud text keeps its tint. */
.flow :deep(:is(.card, .card-sunk, .bg-parchment-card, .bg-parchment-sunk)) {
  background: transparent;
}
.flow :deep(:is(.card, .card-sunk, .border-line)) {
  border-color: color-mix(in srgb, var(--color-sepia) 75%, transparent);
}
.flow :deep(.btn-secondary) {
  background: transparent;
}
.flow :deep(.btn-secondary:hover) {
  background: color-mix(in srgb, var(--color-parchment-sunk) 70%, transparent);
}
/* A section opens below a short ornamental rule, as in a printed module. */
.flow :deep(section > h2:first-child) {
  padding-top: 0.875rem;
  background:
    linear-gradient(var(--color-gold-soft), var(--color-gold-soft)) 0 0.125rem / 2.5rem 1px no-repeat,
    radial-gradient(circle, var(--color-gold) 0.125rem, transparent 0.1563rem) 2.625rem -0.0625rem / 0.375rem 0.375rem no-repeat,
    linear-gradient(var(--color-gold-soft), var(--color-gold-soft)) 3.25rem 0.125rem / 1rem 1px no-repeat;
}
.flow :deep(.read-aloud > h2:first-child) {
  background: none;
  padding-top: 0;
}
/* The scene's text opens with a drop cap. */
.flow :deep([data-book-initial] > p:first-child::first-letter) {
  float: left;
  margin: 0.25rem 0.5rem 0 0;
  color: var(--color-primary);
  font-family: var(--font-display);
  font-size: 3.4em;
  line-height: 0.8;
}
</style>

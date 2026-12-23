<script setup lang="ts">
/**
 * The character feature as the sheet with its most important values beside it: the screenshot of
 * Arvel Merad's sheet (wizard 4 of the example campaign, in the page's language) stands upright in
 * the middle, and armor class, hit points, initiative and spell slots sit beside it, tied to their
 * place by golden lines (on phones two above and two below it, the lines measured from the
 * rendered layout). Nothing moves around; the values change: the sheet plays a small adventure in
 * which Arvel takes hits and casts spells until a long rest, shown over the sheet, fills hit points
 * and spell slots again. Initiative is a d20 the visitor can roll. The values pop in the first time
 * the sheet is in view; changes move with GSAP (bars, the jumping number, rising deltas, the
 * spinning die). With reduced motion the adventure doesn't play by itself and the die shows its
 * result at once.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n, useGlossary } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { gsap, motionEase, ScrollTrigger } from "@/core/motion/gsap";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import { useGsap } from "@/core/motion/useGsap";
import LifeBarCap from "@/modules/characters/components/LifeBarCap.vue";

import { SCREENS } from "../screens";
import ScreenFrame from "./ScreenFrame.vue";

const { t, locale } = useAppI18n();
const { term } = useGlossary();


const ARMOR_CLASS = 12;
const MAX_HP = 26;
const SLOT_MAX = [4, 3];
const HIT = 6;
const INITIATIVE_BONUS = 2;
/** How long each event stays on screen; the long rest gets more time. */
const EVENT_MS = 2600;
const REST_MS = 4800;

type EventKind = "hit" | "cast" | "rest";
/** The adventure, played in a loop: two rounds of a hit and a spell, then a long rest. */
const STORY: EventKind[] = ["hit", "cast", "hit", "cast", "rest"];

type Sheet = { hp: number; temp: number; slots: number[] };
type Event = { kind: EventKind; hpDelta: string | null; slotDelta: string | null; label: string };

/** As on the screenshot. */
const sheet = ref<Sheet>({ hp: 17, temp: 4, slots: [3, 2] });
const event = ref<Event | null>(null);
const step = ref(0);
const resting = computed(() => event.value?.kind === "rest");

/** One event of the adventure: changes the sheet and says what happened. */
function apply(kind: EventKind) {
  const { hp, temp, slots } = sheet.value;
  if (kind === "hit") {
    // Temporary hit points go first.
    const absorbed = Math.min(temp, HIT);
    sheet.value = { hp: Math.max(1, hp - (HIT - absorbed)), temp: temp - absorbed, slots };
    event.value = { kind, hpDelta: `−${HIT}`, slotDelta: null, label: t("landing.characterSheet.events.hit", { n: HIT }) };
    return;
  }
  if (kind === "cast") {
    // The highest slot that is left.
    const level = slots.reduce((highest, count, index) => (count > 0 ? index : highest), -1);
    if (level < 0) return;
    sheet.value = { hp, temp, slots: slots.map((count, index) => (index === level ? count - 1 : count)) };
    event.value = { kind, hpDelta: null, slotDelta: "−1", label: t("landing.characterSheet.events.cast", { n: level + 1 }) };
    return;
  }
  sheet.value = { hp: MAX_HP, temp: 0, slots: [...SLOT_MAX] };
  event.value = {
    kind,
    hpDelta: `+${MAX_HP - hp}`,
    slotDelta: t("landing.characterSheet.restored"),
    label: t("landing.characterSheet.events.rest"),
  };
}

// ---- Initiative -------------------------------------------------------------------------------

const roll = ref<number | null>(null);
const rolling = ref(false);
const shown = ref(20);
const die = ref<HTMLElement | null>(null);
let rollAnimation: gsap.core.Timeline | undefined;

const d20 = () => Math.floor(Math.random() * 20) + 1;

/** The die spins twice and grows while its face flickers, then lands on the result with a bounce. */
function rollCheck() {
  if (rolling.value) return;
  const result = d20();
  const finish = () => {
    shown.value = result;
    roll.value = result;
    rolling.value = false;
  };
  if (reduceMotion.value || !die.value) {
    finish();
    return;
  }
  rolling.value = true;
  const faces = { flip: 0 };
  let last = 0;
  rollAnimation = gsap
    .timeline({ onComplete: finish })
    .to(die.value, { rotation: "+=720", duration: 0.9, ease: motionEase("out") }, 0)
    .to(die.value, { scale: 1.3, duration: 0.3, ease: motionEase("out") }, 0)
    .to(
      faces,
      {
        flip: 12,
        duration: 0.85,
        ease: "none",
        onUpdate: () => {
          if (Math.floor(faces.flip) === last) return;
          last = Math.floor(faces.flip);
          shown.value = d20();
        },
      },
      0,
    )
    .to(die.value, { scale: 1, duration: 0.5, ease: motionEase("spring") }, 0.75);
}

const rollText = computed(() => {
  if (roll.value === null) return t("landing.characterSheet.rollPrompt");
  const total = roll.value + INITIATIVE_BONUS;
  if (roll.value === 20) return t("landing.characterSheet.critical", { total });
  return t("landing.characterSheet.rollResult", { roll: roll.value, modifier: INITIATIVE_BONUS, total });
});

// ---- Values that change -----------------------------------------------------------------------

/** The lean of the temporary hit points, the slanted join of the sheet's life bar. */
const TEMP_LEAN = -20;
const hpValue = ref<HTMLElement | null>(null);
const hpBar = ref<HTMLElement | null>(null);
const tempBar = ref<HTMLElement | null>(null);

/** The bars follow the hit points; the temporary ones sit right after them. A long rest fills slower. */
function paintBars(immediate: boolean) {
  if (!hpBar.value || !tempBar.value) return;
  const hp = sheet.value.hp / MAX_HP;
  const temp = sheet.value.temp / MAX_HP;
  const vars = { duration: resting.value ? 1.6 : 0.8, ease: motionEase("out") };
  if (immediate || reduceMotion.value) {
    gsap.set(hpBar.value, { scaleX: hp });
    gsap.set(tempBar.value, { xPercent: hp * 100, scaleX: temp, skewX: TEMP_LEAN });
    return;
  }
  gsap.to(hpBar.value, { ...vars, scaleX: hp });
  gsap.to(tempBar.value, { ...vars, xPercent: hp * 100, scaleX: temp, skewX: TEMP_LEAN });
}

watch(
  () => sheet.value.hp,
  () => {
    paintBars(false);
    if (reduceMotion.value || !hpValue.value) return;
    // The number jumps when it changes.
    gsap.fromTo(hpValue.value, { scale: 1.45 }, { scale: 1, duration: 0.7, ease: motionEase("spring") });
  },
);
watch(() => sheet.value.temp, () => paintBars(false));

/** Deltas rise from the value, grow and fade away upwards. */
function deltaEnter(el: Element, done: () => void) {
  if (reduceMotion.value) return done();
  gsap.fromTo(
    el,
    { autoAlpha: 0, y: 14, scale: 0.7 },
    { autoAlpha: 1, y: 0, scale: 1.2, duration: 0.5, ease: motionEase("spring"), onComplete: done },
  );
}
function deltaLeave(el: Element, done: () => void) {
  if (reduceMotion.value) return done();
  gsap.to(el, { autoAlpha: 0, y: -22, scale: 1, duration: 0.6, ease: motionEase("out"), onComplete: done });
}

// ---- Playing while in view --------------------------------------------------------------------

const stage = ref<HTMLElement | null>(null);
const sheetEl = ref<HTMLElement | null>(null);
const screenEl = ref<HTMLElement | null>(null);
const reduceMotion = useReducedMotion();
let next: gsap.core.Tween | undefined;
let resize: ResizeObserver | undefined;

/** The next event of the adventure; each one plans the one after it. */
function schedule(delay: number) {
  next?.kill();
  next = gsap.delayedCall(delay / 1000, () => {
    const kind = STORY[step.value % STORY.length]!;
    step.value += 1;
    apply(kind);
    schedule(kind === "rest" ? REST_MS : EVENT_MS);
  });
}

/**
 * The values around the sheet pop in one after another the first time it is in view, then the
 * adventure plays; it rests while the sheet is out of view. With reduced motion everything is
 * there at once and nothing plays by itself.
 */
useGsap(stage, ({ reduced }) => {
  paintBars(true);
  if (reduced) return;
  const cards = gsap.utils.toArray<HTMLElement>(".piece > *");
  gsap.set(cards, { autoAlpha: 0, y: 30, scale: 0.75 });
  let started = false;
  ScrollTrigger.create({
    trigger: stage.value,
    start: "top 70%",
    end: "bottom 30%",
    onToggle: (self) => {
      if (!self.isActive) {
        next?.pause();
        return;
      }
      if (started) {
        next?.resume();
        return;
      }
      started = true;
      gsap.to(cards, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.7,
        ease: motionEase("spring"),
        stagger: 0.15,
        clearProps: "transform,opacity,visibility",
      });
      schedule(EVENT_MS);
    },
  });
  return () => {
    next?.kill();
    next = undefined;
    rollAnimation?.progress(1);
  };
});

onMounted(() => {
  measureLines();
  if (typeof ResizeObserver !== "undefined" && sheetEl.value) {
    resize = new ResizeObserver(() => measureLines());
    resize.observe(sheetEl.value);
  }
});

onBeforeUnmount(() => resize?.disconnect());

/**
 * Where each value sits beside the sheet (`x`/`y`, top left corner), the place on the sheet it
 * belongs to (`ax`/`ay`, measured on the screenshot) and where its line ends (`ex`/`ey`), all in
 * percent of the sheet's width and height. Armor class stands left of it, the rest to the right,
 * over the inventory, so no card hides what its line points at.
 */
const PIECES = {
  ac: { x: -31, y: 19, ax: 9, ay: 25.8, ex: -11, ey: 27 },
  hp: { x: 70, y: -4, ax: 21.4, ay: 7, ex: 70, ey: 4 },
  dice: { x: 72, y: 24, ax: 33.8, ay: 25.8, ex: 72, ey: 29 },
  slots: { x: 70, y: 74, ax: 30, ay: 86.6, ex: 70, ey: 81 },
} as const;
/** The first row of spell slots per language where it differs: the German sheet gives "Inspiration geben" a line of its own. */
const SLOT_ROW: Partial<Record<string, number>> = { de: 91.6 };
const pieces = computed(() => ({
  ...PIECES,
  slots: { ...PIECES.slots, ay: SLOT_ROW[locale.value] ?? PIECES.slots.ay },
}));
/** Height of the screenshot per width (1671 / 1500). */
const SHEET_RATIO = 1.114;

type PieceId = keyof typeof PIECES;
type Line = { id: PieceId; x1: number; y1: number; x2: number; y2: number };

/**
 * Phones: the values sit in rows above and below the sheet, so their lines are measured from the
 * rendered layout (px within the sheet). Each line runs from the value's place on the sheet to the
 * nearest edge of its card, straight up or down where the card's width allows it.
 */
const mobileLines = ref<Line[]>([]);
const mobileSize = ref({ width: 0, height: 0 });

function measureLines() {
  const box = sheetEl.value?.getBoundingClientRect();
  const screen = screenEl.value?.getBoundingClientRect();
  if (!box || !screen || window.matchMedia?.("(min-width: 48rem)").matches) {
    mobileLines.value = [];
    return;
  }
  const lines: Line[] = [];
  for (const id of Object.keys(PIECES) as PieceId[]) {
    const card = sheetEl.value?.querySelector(`[data-piece="${id}"]`)?.getBoundingClientRect();
    if (!card) continue;
    const x1 = screen.left - box.left + (pieces.value[id].ax / 100) * screen.width;
    const y1 = screen.top - box.top + (pieces.value[id].ay / 100) * screen.height;
    const above = card.bottom <= screen.top + 1;
    const inset = Math.min(24, card.width / 2);
    const x2 = Math.min(Math.max(x1, card.left - box.left + inset), card.right - box.left - inset);
    const y2 = (above ? card.bottom : card.top) - box.top;
    lines.push({ id, x1, y1, x2, y2 });
  }
  mobileSize.value = { width: box.width, height: box.height };
  mobileLines.value = lines;
}
void nextTick(measureLines);

const pieceStyle = (id: PieceId) => ({ "--x": PIECES[id].x, "--y": PIECES[id].y });
const eventIcon: Record<EventKind, "ui-swords" | "ui-sparkle" | "ui-hourglass"> = {
  hit: "ui-swords",
  cast: "ui-sparkle",
  rest: "ui-hourglass",
};
const restTitle: MessageKey = "landing.characterSheet.events.rest";
</script>

<template>
  <div
    ref="stage"
    class="stage"
    :class="{ resting }"
  >
    <!-- What just happened in the adventure -->
    <div
      class="event-row"
      aria-hidden="true"
    >
      <Transition
        name="event"
        mode="out-in"
      >
        <span
          v-if="event"
          :key="step"
          class="event-chip"
          :class="`event-${event.kind}`"
        >
          <Icon
            :name="eventIcon[event.kind]"
            :size="16"
          />
          {{ event.label }}
        </span>
      </Transition>
    </div>

    <div
      ref="sheetEl"
      class="sheet"
    >
      <div
        ref="screenEl"
        class="screen"
      >
        <ScreenFrame :screen="SCREENS.character" />

        <!-- The long rest, over the sheet -->
        <Transition name="rest">
          <div
            v-if="resting"
            class="rest-veil"
            aria-hidden="true"
          >
            <div class="rest-card">
              <Icon
                name="ui-hourglass"
                :size="32"
                class="text-gold-light"
              />
              <p class="font-heading text-[1.375rem] font-bold text-parchment md:text-[1.75rem]">
                {{ t(restTitle) }}
              </p>
              <p class="text-[0.875rem] text-parchment/85 md:text-[1rem]">
                {{ t("landing.characterSheet.restText") }}
              </p>
            </div>
          </div>
        </Transition>

        <svg
          class="links"
          :viewBox="`0 0 100 ${100 * SHEET_RATIO}`"
          aria-hidden="true"
        >
          <line
            v-for="(piece, id) in pieces"
            :key="id"
            :x1="piece.ax"
            :y1="piece.ay * SHEET_RATIO"
            :x2="piece.ex"
            :y2="piece.ey * SHEET_RATIO"
            class="link"
          />
        </svg>
        <span
          v-for="(piece, id) in pieces"
          :key="`dot-${id}`"
          class="anchor"
          :style="{ left: `${piece.ax}%`, top: `${piece.ay}%` }"
          aria-hidden="true"
        />
      </div>

      <!-- Phones: lines from the sheet to the rows above and below it -->
      <svg
        v-if="mobileLines.length"
        class="mobile-links"
        :viewBox="`0 0 ${mobileSize.width} ${mobileSize.height}`"
        aria-hidden="true"
      >
        <g
          v-for="line in mobileLines"
          :key="line.id"
        >
          <line
            :x1="line.x1"
            :y1="line.y1"
            :x2="line.x2"
            :y2="line.y2"
            class="mobile-link"
          />
          <circle
            :cx="line.x2"
            :cy="line.y2"
            r="3"
            class="mobile-link-end"
          />
        </g>
      </svg>

      <ul class="pieces">
        <!-- Armor class as the sheet's shield -->
        <li
          class="piece piece-ac"
          :data-piece="'ac'"
          :style="pieceStyle('ac')"
          aria-hidden="true"
        >
          <div class="piece-shield">
            <span class="shield">
              <svg viewBox="0 0 100 100">
                <path
                  d="M50 4 91 15v31c0 22-12.5 39.5-41 50C21.5 85.5 9 68 9 46V15Z"
                  class="shield-body"
                />
                <path
                  d="M50 7 88 17.4V46c0 20.1-11.3 36.2-38 46.5C23.3 82.2 12 66.1 12 46V17.4Z"
                  class="shield-line"
                />
              </svg>
              <span class="shield-value">{{ ARMOR_CLASS }}</span>
            </span>
            <span class="piece-label mt-1 text-center">{{ term("armorClass") }}</span>
          </div>
        </li>

        <!-- Hit points -->
        <li
          class="piece piece-hp"
          :data-piece="'hp'"
          :style="pieceStyle('hp')"
          aria-hidden="true"
        >
          <div
            class="piece-card w-56"
            :class="{ restoring: resting }"
          >
            <p class="piece-label">
              <Icon
                name="ui-heart-line"
                :size="16"
                class="text-gold"
              />
              {{ term("hitPoints") }}
            </p>
            <p class="mt-1 font-heading text-[1.625rem] leading-none text-heading">
              <span
                ref="hpValue"
                class="inline-block"
              >{{ sheet.hp }}</span>
              <span
                v-if="sheet.temp"
                class="ml-1 text-[0.9375rem] text-hp-temp"
              >+{{ sheet.temp }}</span>
              <span class="text-ink-3"> / {{ MAX_HP }}</span>
            </p>
            <div class="rail-frame mt-2">
              <div class="rail">
                <span
                  ref="hpBar"
                  class="bar-fill bar-hp"
                />
                <span
                  ref="tempBar"
                  class="bar-fill bar-temp"
                />
              </div>
              <LifeBarCap class="rail-cap rail-cap-left" />
              <LifeBarCap
                right
                class="rail-cap rail-cap-right"
              />
            </div>
            <Transition
              :css="false"
              @enter="deltaEnter"
              @leave="deltaLeave"
            >
              <span
                v-if="event?.hpDelta"
                :key="step"
                class="delta"
                :class="event.hpDelta.startsWith('+') ? 'text-ok' : 'text-danger'"
              >{{ event.hpDelta }}</span>
            </Transition>
          </div>
        </li>

        <!-- Spell slots -->
        <li
          class="piece piece-slots"
          :data-piece="'slots'"
          :style="pieceStyle('slots')"
          aria-hidden="true"
        >
          <div
            class="piece-card w-52"
            :class="{ restoring: resting }"
          >
            <p class="piece-label">
              <Icon
                name="ui-star"
                :size="16"
                class="text-brand"
              />
              {{ t("landing.characterSheet.slots") }}
            </p>
            <ul class="mt-2 flex flex-col gap-1.5">
              <li
                v-for="(max, level) in SLOT_MAX"
                :key="level"
                class="flex items-center gap-2 text-[0.875rem] text-ink-2"
              >
                <span class="w-12 shrink-0 md:w-14">{{ t("landing.characterSheet.slotLevel", { n: level + 1 }) }}</span>
                <span
                  v-for="slot in max"
                  :key="slot"
                  class="slot"
                  :class="{ 'slot-full': slot <= (sheet.slots[level] ?? 0) }"
                  :style="resting ? { transitionDelay: `${(level * 4 + slot) * 90}ms` } : undefined"
                />
              </li>
            </ul>
            <p class="slot-note">
              <Transition
                :css="false"
                @enter="deltaEnter"
                @leave="deltaLeave"
              >
                <span
                  v-if="event?.slotDelta"
                  :key="step"
                  class="inline-block"
                  :class="event.kind === 'rest' ? 'text-ok' : 'text-danger'"
                >{{ event.slotDelta }}</span>
              </Transition>
            </p>
          </div>
        </li>

        <!-- Initiative: a d20 to roll -->
        <li
          class="piece piece-dice"
          :data-piece="'dice'"
          :style="pieceStyle('dice')"
        >
          <button
            data-track="landing.characterSheet.roll"
            type="button"
            class="piece-card dice-card"
            :aria-label="t('landing.characterSheet.roll')"
            @click="rollCheck"
          >
            <span
              ref="die"
              class="die"
              :class="{ 'die-critical': roll === 20 && !rolling }"
              aria-hidden="true"
            >
              <svg viewBox="0 0 100 100">
                <path
                  d="M50 4 90 27v46L50 96 10 73V27Z"
                  class="die-body"
                />
                <path
                  d="M50 4 30 62h40ZM10 27l20 35M90 27 70 62M30 62 10 73M70 62l20 11M30 62l20 34 20-34"
                  class="die-edges"
                />
              </svg>
              <span class="die-value">{{ shown }}</span>
            </span>
            <span class="flex min-w-0 flex-col text-left">
              <span class="piece-label">
                <Icon
                  name="aktion-wuerfeln"
                  :size="16"
                  class="text-brand"
                />
                {{ t("landing.characterSheet.check") }}
              </span>
              <span
                class="mt-0.5 text-[0.9375rem] text-ink"
                aria-live="polite"
              >{{ rolling ? t("landing.characterSheet.rolling") : rollText }}</span>
            </span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.stage {
  position: relative;
}
@media (min-width: 48rem) {
  .stage {
    padding: 64px 0 72px;
  }
}

.sheet {
  --sheet-ratio: 1.114;
  position: relative;
  container-type: inline-size;
}
@media (min-width: 48rem) {
  .sheet {
    max-width: 28rem;
    margin-inline: auto;
  }
}
@media (min-width: 64rem) {
  .sheet {
    max-width: 42rem;
  }
}
.screen {
  position: relative;
}

/* ---- What happened ---- */
.event-row {
  display: flex;
  min-height: 36px;
  align-items: center;
  justify-content: center;
  margin-bottom: 12px;
}
@media (min-width: 48rem) {
  .event-row {
    position: absolute;
    top: 14px;
    right: 0;
    left: 0;
    margin: 0;
  }
}
.event-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: 1px solid;
  border-radius: 999px;
  font-size: 0.9375rem;
  font-weight: 600;
}
.event-hit {
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.event-cast {
  border-color: var(--color-violet);
  background: var(--color-violet-soft);
  color: var(--color-violet);
}
.event-rest {
  border-color: var(--color-gold);
  background: var(--color-navy-950);
  color: var(--color-gold-light);
}
.event-enter-active,
.event-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}
.event-enter-from,
.event-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* ---- Long rest over the sheet ---- */
.rest-veil {
  position: absolute;
  top: 0;
  left: 0;
  /* Above the lines and anchors (z-index 1), below the value cards (2, later in the page). */
  z-index: 2;
  display: flex;
  width: 100%;
  aspect-ratio: 1500 / 1671;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-card);
  background: color-mix(in srgb, var(--color-navy-950) 72%, transparent);
  backdrop-filter: blur(2px);
  pointer-events: none;
}
.rest-card {
  display: flex;
  max-width: 80%;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 16px 24px;
  border: 1px solid var(--color-gold);
  border-radius: var(--radius-card);
  background: var(--color-navy-950);
  text-align: center;
  box-shadow: 0 0 40px color-mix(in srgb, var(--color-gold) 35%, transparent);
}
.rest-enter-active,
.rest-leave-active {
  transition: opacity 0.5s ease;
}
.rest-enter-from,
.rest-leave-to {
  opacity: 0;
}

/* ---- Lines and anchors ---- */
.links {
  display: none;
}
.anchor {
  position: absolute;
  z-index: 1;
  display: block;
  width: 10px;
  height: 10px;
  margin: -5px 0 0 -5px;
  border: 2px solid var(--color-gold-light);
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-gold-light) 35%, transparent);
  pointer-events: none;
}
.mobile-links {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.mobile-link {
  stroke: var(--color-gold);
  stroke-width: 1.5;
}
.mobile-link-end {
  fill: var(--color-gold);
}
@media (min-width: 48rem) {
  .mobile-links {
    display: none;
  }
  .links {
    position: absolute;
    top: 0;
    left: 0;
    display: block;
    width: 100%;
    aspect-ratio: 1500 / 1671;
    overflow: visible;
    pointer-events: none;
  }
  .anchor {
    z-index: auto;
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
  }
}
.link {
  stroke: var(--color-gold);
  stroke-width: 0.2;
}

/*
 * ---- Pieces: on phones armor class and hit points above the sheet, the spell slots and initiative
 * below it (each on the side of its place on the sheet, so the lines don't cross); beside it from md on
 */
.pieces {
  display: contents;
}
/* The cards inside pop in with GSAP the first time the sheet is in view. */
.piece {
  position: relative;
  z-index: 2;
}
@media (max-width: 47.99rem) {
  .sheet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 12px;
    row-gap: 28px;
  }
  .screen {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .piece-ac {
    grid-area: 1 / 1;
  }
  .piece-hp {
    grid-area: 1 / 2;
  }
  .piece-dice {
    grid-area: 3 / 2;
  }
  .piece-slots {
    grid-area: 3 / 1;
  }
}
@media (min-width: 48rem) {
  .piece {
    position: absolute;
    left: calc(var(--x) * 1%);
    top: calc(var(--y) * var(--sheet-ratio) * 1cqw);
  }
}

.piece-card {
  position: relative;
  display: block;
  padding: 12px 14px;
  border: 1px solid var(--color-gold);
  border-radius: var(--radius-card);
  background: var(--color-parchment-card);
  box-shadow: var(--shadow-popover);
  transition: box-shadow 0.5s ease;
}
@media (max-width: 47.99rem) {
  .piece-card {
    width: 100%;
    height: 100%;
    box-shadow: var(--shadow-soft);
  }
}
/* A long rest lights the values it fills up. */
.piece-card.restoring {
  box-shadow:
    0 0 0 3px var(--color-gold-light),
    0 0 28px color-mix(in srgb, var(--color-gold-light) 70%, transparent);
}
.piece-label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--color-ink-2);
  font-family: var(--font-heading);
  font-size: 0.875rem;
  font-weight: 700;
}


.rail-frame {
  position: relative;
  padding: 0 7px;
}
.rail {
  position: relative;
  height: 14px;
  overflow: hidden;
  border: 1.5px solid var(--color-gold);
  border-radius: 999px;
  background: var(--color-navy-900);
}
.rail::after {
  content: "";
  position: absolute;
  inset: 0;
  border: 0.5px solid color-mix(in srgb, var(--color-gold-bright) 80%, transparent);
  border-radius: inherit;
}
.rail-cap {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 19px;
  translate: 0 -50%;
}
.rail-cap-left {
  left: 0;
}
.rail-cap-right {
  right: 0;
}
/* Both span the bar and are scaled by GSAP; the temporary hit points are moved behind the others. */
.bar-fill {
  position: absolute;
  inset: 0;
  transform-origin: 0 50%;
  transform: scaleX(0);
}
.bar-hp {
  background: var(--color-primary);
}
.bar-temp {
  background: linear-gradient(
    to top right,
    var(--color-hp-temp),
    color-mix(in srgb, var(--color-hp-temp) 65%, var(--color-parchment-card))
  );
}

.slot {
  width: 12px;
  height: 12px;
  border: 1.5px solid var(--color-brand);
  border-radius: 999px;
  transition: background-color 0.4s ease;
}
.slot-full {
  background: var(--color-brand);
}

.delta {
  position: absolute;
  top: 36px;
  right: 12px;
  font-family: var(--font-heading);
  font-size: 1.25rem;
  font-weight: 700;
  pointer-events: none;
}
/* What changed in the slots, on its own line below them. */
.slot-note {
  min-height: 22px;
  margin-top: 6px;
  font-family: var(--font-heading);
  font-size: 0.9375rem;
  font-weight: 700;
}

/* ---- Armor class ---- */
.piece-shield {
  position: relative;
  display: flex;
  width: 132px;
  flex-direction: column;
  align-items: center;
  margin: 0 auto;
}
@media (max-width: 47.99rem) {
  .piece-shield {
    width: 100%;
    height: 100%;
    padding: 12px;
    border: 1px solid var(--color-gold);
    border-radius: var(--radius-card);
    background: var(--color-parchment-card);
    box-shadow: var(--shadow-soft);
  }
}
/* The shield and its value: the value sits in the shield's optical middle, above the tip. */
.shield {
  position: relative;
  display: block;
  width: 104px;
  filter: drop-shadow(0 10px 14px color-mix(in srgb, var(--color-navy-950) 40%, transparent));
}
.shield svg {
  display: block;
  width: 100%;
  height: auto;
}
.shield-body {
  fill: var(--color-primary);
  stroke: var(--color-gold);
  stroke-width: 3.5;
  stroke-linejoin: round;
}
.shield-line {
  fill: none;
  stroke: var(--color-gold-bright);
  stroke-width: 0.9;
  stroke-opacity: 0.8;
}
.shield-value {
  position: absolute;
  top: 43%;
  right: 0;
  left: 0;
  transform: translateY(-50%);
  text-align: center;
  color: var(--color-parchment-card);
  font-family: var(--font-heading);
  font-size: 2.5rem;
  font-weight: 700;
  line-height: 1;
}
@media (max-width: 47.99rem) {
  .shield {
    width: 64px;
  }
  .shield-value {
    font-size: 1.5rem;
  }
}
@media (min-width: 48rem) {
  .piece-shield .piece-label {
    padding: 2px 10px;
    border: 1px solid var(--color-gold);
    border-radius: 999px;
    background: var(--color-parchment-card);
  }
}

/* ---- Strength check ---- */
.dice-card {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  transition: border-color 0.2s ease;
}
@media (min-width: 48rem) {
  .dice-card {
    width: 14rem;
  }
}
@media (max-width: 47.99rem) {
  .dice-card {
    flex-direction: column;
    gap: 6px;
    text-align: center;
  }
  .dice-card > .flex {
    align-items: center;
    text-align: center;
  }
}
.dice-card:hover {
  border-color: var(--color-primary);
}
.die {
  position: relative;
  display: inline-flex;
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
}
.die svg {
  position: absolute;
  inset: 0;
}
.die-body {
  fill: var(--color-navy-950);
  stroke: var(--color-gold);
  stroke-width: 3;
}
.die-edges {
  fill: none;
  stroke: var(--color-gold-soft);
  stroke-width: 1.5;
  opacity: 0.6;
}
.die-value {
  position: relative;
  margin-top: 8px;
  color: var(--color-gold-light);
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
}
.die-critical .die-body {
  fill: var(--color-primary);
}

:root[data-reduced-motion] .slot,
:root[data-reduced-motion] .piece-card {
  transition: none;
}
</style>

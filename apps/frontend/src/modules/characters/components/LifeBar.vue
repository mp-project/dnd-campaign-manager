<script setup lang="ts">
/**
 * The sheet's hit points as a wide rail between two gold end ornaments: wine red for the current ones,
 * temporary ones joined to them at a slant as a shimmering blue ward whose light keeps moving (still
 * with less motion). When current and temporary ones pass the maximum the scale grows to them. Each
 * part names its number inside while it fits, else the hit points stand below the rail.
 * What changes them, here or at somebody else's screen, can be felt: damage shakes the bar, leaves
 * the lost part glowing for a moment and lets its number rise; healing lights up.
 * Whether a number fits is measured with a `ResizeObserver`, since the rail follows its column's width.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { useAppI18n } from "@/core/i18n";

import LifeBarCap from "./LifeBarCap.vue";

const props = defineProps<{ hp: number; max: number; temp: number }>();
const { t } = useAppI18n();

const SLANT = "0.3125rem";
const scale = computed(() => Math.max(props.max, props.hp + props.temp, 1));
const percent = (value: number) => Math.max(0, Math.min(100, (value / scale.value) * 100));
const share = (value: number) => `${percent(value)}%`;
const low = computed(() => props.max > 0 && props.hp / props.max < 0.35);
const joined = computed(() => props.hp > 0 && props.temp > 0);
const full = computed(() => props.hp + props.temp >= scale.value);

const fillStyle = computed(() => ({
  width: joined.value ? `calc(${share(props.hp)} + ${SLANT})` : share(props.hp),
  clipPath: joined.value ? `polygon(0 0, 100% 0, calc(100% - 2 * ${SLANT}) 100%, 0 100%)` : "none",
}));
const wardStyle = computed(() => {
  const before = joined.value ? SLANT : "0rem";
  const after = full.value ? "0rem" : SLANT;
  return {
    left: `calc(${share(props.hp)} - ${before})`,
    width: `calc(${share(props.temp)} + ${before} + ${after})`,
    clipPath: `polygon(calc(2 * ${before}) 0, 100% 0, calc(100% - 2 * ${after}) 100%, 0 100%)`,
  };
});

const track = ref<HTMLElement>();
const hpLabel = ref<HTMLElement>();
const tempLabel = ref<HTMLElement>();
const fits = ref({ hp: true, temp: true });
function measure(): void {
  const width = track.value?.clientWidth ?? 0;
  if (!width) return;
  const room = (value: number) => (width * percent(value)) / 100;
  fits.value = {
    hp: props.hp > 0 && (hpLabel.value?.offsetWidth ?? 0) + 12 < room(props.hp),
    temp: props.temp > 0 && (tempLabel.value?.offsetWidth ?? 0) + 10 < room(props.temp),
  };
}
let observer: ResizeObserver | null = null;
onMounted(() => {
  measure();
  if (typeof ResizeObserver === "undefined" || !track.value) return;
  observer = new ResizeObserver(measure);
  observer.observe(track.value);
});
onBeforeUnmount(() => observer?.disconnect());
watch(() => [props.hp, props.max, props.temp], () => void nextTick(measure));

type Change = { id: number; amount: number; kind: "damage" | "heal" | "temp"; from: number };
const changes = ref<Change[]>([]);
const latest = computed(() => changes.value.at(-1) ?? null);
let count = 0;
watch(
  () => [props.hp, props.temp] as const,
  ([hp, temp], [oldHp, oldTemp]) => {
    const amount = hp + temp - oldHp - oldTemp;
    if (!amount) return;
    const kind = amount < 0 ? "damage" : hp > oldHp ? "heal" : "temp";
    changes.value = [...changes.value, { id: ++count, amount, kind, from: oldHp + oldTemp }];
  },
);
const done = (id: number) => (changes.value = changes.value.filter((change) => change.id !== id));

</script>

<template>
  <div
    class="relative px-3.5"
    role="meter"
    :aria-valuenow="hp"
    aria-valuemin="0"
    :aria-valuemax="max"
    :aria-label="temp ? t('common.hp.labelWithTemp', { hp, max, temp }) : t('common.hp.label', { hp, max })"
  >
    <div
      :key="latest?.kind === 'temp' ? 0 : (latest?.id ?? 0)"
      class="bar relative rounded-full"
      :class="latest && `is-${latest.kind}`"
    >
      <div
        ref="track"
        class="track relative h-10 overflow-hidden rounded-full border-2 border-gold bg-navy-900"
      >
        <span
          v-if="latest?.kind === 'damage'"
          class="lost absolute inset-y-0 left-0 bg-alert"
          :style="{ width: share(latest.from) }"
        />
        <span
          v-if="hp > 0"
          class="fill absolute inset-y-0 left-0"
          :class="low ? 'is-low' : ''"
          :style="fillStyle"
        />
        <span
          v-if="temp"
          :key="latest?.kind === 'temp' ? latest.id : 'temp'"
          class="ward absolute inset-y-0"
          :style="wardStyle"
        />
        <span
          ref="hpLabel"
          class="label absolute top-1/2 font-heading text-[1.1875rem] leading-none font-semibold whitespace-nowrap text-parchment-card tabular-nums"
          :class="fits.hp ? '' : 'invisible'"
          :style="{ left: `${percent(hp) / 2}%` }"
        >{{ hp }} / {{ max }}</span>
        <span
          v-if="temp"
          ref="tempLabel"
          class="label absolute top-1/2 font-heading text-[1.1875rem] leading-none font-semibold whitespace-nowrap text-parchment-card tabular-nums"
          :class="fits.temp ? '' : 'invisible'"
          :style="{ left: `${percent(hp) + percent(temp) / 2}%` }"
        >+{{ temp }}</span>
      </div>
      <LifeBarCap
        v-for="side in ['left', 'right']"
        :key="side"
        :right="side === 'right'"
        class="pointer-events-none absolute top-1/2 h-[2.875rem] w-[2.125rem] -translate-y-1/2"
        :class="side === 'left' ? '-left-[0.9375rem]' : '-right-[0.9375rem]'"
      />
    </div>
    <p
      v-if="!fits.hp"
      class="mt-1 text-center font-heading font-semibold text-brand tabular-nums"
      aria-hidden="true"
    >
      {{ t("common.hp.short", { hp, max }) }}
    </p>
    <span
      v-for="change in changes"
      :key="change.id"
      class="rise pointer-events-none absolute top-0 right-8 text-[1.75rem] leading-none font-bold tabular-nums"
      :class="{ damage: 'text-danger', heal: 'text-ok', temp: 'text-info' }[change.kind]"
      aria-hidden="true"
      @animationend="done(change.id)"
    >{{ change.amount > 0 ? `+${change.amount}` : `−${-change.amount}` }}</span>
  </div>
</template>

<style scoped>
.track::after {
  content: "";
  position: absolute;
  inset: 0;
  border: 1px solid color-mix(in srgb, var(--color-gold-bright) 80%, transparent);
  border-radius: inherit;
  pointer-events: none;
}
.fill {
  background: var(--color-primary);
  transition:
    width var(--motion-duration-slow) var(--motion-ease-out),
    background-color var(--motion-duration-slow) var(--motion-ease-out);
}
.fill.is-low {
  background: linear-gradient(90deg, var(--color-danger), var(--color-alert));
}
.label {
  translate: -50% -50%;
  text-shadow: 0 1px 3px var(--color-navy-950), 0 0 2px var(--color-navy-950);
  transition: left var(--motion-duration-slow) var(--motion-ease-out);
}
.is-damage {
  animation: shake 420ms var(--motion-ease-standard);
}
.is-heal {
  animation: glow 900ms var(--motion-ease-out);
}
.lost {
  animation: lost 900ms var(--motion-ease-in-out) forwards;
}
.ward {
  overflow: hidden;
  background: linear-gradient(
    to top right,
    var(--color-hp-temp),
    color-mix(in srgb, var(--color-hp-temp) 65%, var(--color-parchment-card))
  );
  transition:
    left var(--motion-duration-slow) var(--motion-ease-out),
    width var(--motion-duration-slow) var(--motion-ease-out);
  animation:
    ward-raise 700ms var(--motion-ease-out),
    ward-pulse 3.4s var(--motion-ease-in-out) 700ms infinite;
}
.ward::before {
  content: "";
  position: absolute;
  pointer-events: none;
  inset: 0 -60%;
  background: linear-gradient(
    105deg,
    transparent 38%,
    color-mix(in srgb, var(--color-parchment-card) 45%, transparent) 50%,
    transparent 62%
  );
  animation: ward-sweep 3.8s var(--motion-ease-in-out) infinite;
}
.rise {
  animation: rise 1200ms var(--motion-ease-out) forwards;
  text-shadow: 0 0 4px var(--color-parchment-card), 0 0 4px var(--color-parchment-card);
}
@keyframes shake {
  20% { transform: translateX(-5px) rotate(-0.4deg); }
  40% { transform: translateX(5px) rotate(0.4deg); }
  60% { transform: translateX(-3px); }
  80% { transform: translateX(2px); }
}
@keyframes glow {
  25% { box-shadow: 0 0 0 4px var(--color-ok-soft), 0 0 1.5rem var(--color-online); }
}
@keyframes ward-raise {
  from { filter: brightness(1.8); transform: scaleY(1.35); }
}
@keyframes ward-pulse {
  50% { filter: brightness(1.15) saturate(1.15); }
}
@keyframes ward-sweep {
  from { transform: translateX(-45%); }
  to { transform: translateX(45%); }
}
@keyframes lost {
  40% { opacity: 0.9; }
  100% { opacity: 0; }
}
@keyframes rise {
  0% { opacity: 0; transform: translateY(0.25rem) scale(0.7); }
  20% { opacity: 1; transform: translateY(-1rem) scale(1.1); }
  70% { opacity: 1; transform: translateY(-1.75rem) scale(1); }
  100% { opacity: 0; transform: translateY(-2.5rem) scale(1); }
}
</style>

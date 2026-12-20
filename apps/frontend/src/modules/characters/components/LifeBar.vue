<script setup lang="ts">
/**
 * The sheet's hit points as a wide bar with the numbers in it, temporary ones behind them as a
 * shimmering blue ward: its light keeps moving (still with less motion).
 * What changes them, here or at somebody else's screen, can be felt: damage shakes the bar, leaves
 * the lost part glowing for a moment and lets its number rise; healing lights up.
 */
import { computed, ref, watch } from "vue";

import { useAppI18n } from "@/core/i18n";

const props = defineProps<{ hp: number; max: number; temp: number }>();
const { t } = useAppI18n();

const scale = computed(() => Math.max(props.max, props.hp + props.temp, 1));
const share = (value: number) => `${Math.max(0, Math.min(100, (value / scale.value) * 100))}%`;
const low = computed(() => props.max > 0 && props.hp / props.max < 0.35);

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
    class="relative"
    role="meter"
    :aria-valuenow="hp"
    aria-valuemin="0"
    :aria-valuemax="max"
    :aria-label="temp ? t('common.hp.labelWithTemp', { hp, max, temp }) : t('common.hp.label', { hp, max })"
  >
    <div
      :key="latest?.kind === 'temp' ? 0 : (latest?.id ?? 0)"
      class="bar relative h-11 overflow-hidden rounded-full border-2 border-gold bg-navy-900"
      :class="latest && `is-${latest.kind}`"
    >
      <span
        v-if="latest?.kind === 'damage'"
        class="lost absolute inset-y-0 left-0 bg-alert"
        :style="{ width: share(latest.from) }"
      />
      <span
        class="fill absolute inset-y-0 left-0"
        :class="low ? 'is-low' : ''"
        :style="{ width: share(hp) }"
      />
      <span
        v-if="temp"
        :key="latest?.kind === 'temp' ? latest.id : 'temp'"
        class="hp-temp ward absolute inset-y-0"
        :style="{ left: share(hp), width: share(temp) }"
      />
      <span class="gloss absolute inset-x-0 top-0 h-1/2" />
      <span class="value absolute inset-0 flex items-center justify-center gap-1.5 text-parchment-card tabular-nums">
        <b class="text-[1.375rem] leading-none">{{ hp }}</b>
        <span class="text-[1rem] leading-none">/ {{ max }}</span>
        <b
          v-if="temp"
          class="text-[1.125rem] leading-none"
        >+{{ temp }}</b>
      </span>
    </div>
    <span
      v-for="change in changes"
      :key="change.id"
      class="rise pointer-events-none absolute top-0 right-6 text-[1.75rem] leading-none font-bold tabular-nums"
      :class="{ damage: 'text-danger', heal: 'text-ok', temp: 'text-info' }[change.kind]"
      aria-hidden="true"
      @animationend="done(change.id)"
    >{{ change.amount > 0 ? `+${change.amount}` : `−${-change.amount}` }}</span>
  </div>
</template>

<style scoped>
.fill {
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-bright));
  transition: width var(--motion-duration-slow) var(--motion-ease-out);
}
.fill.is-low {
  background: linear-gradient(90deg, var(--color-danger), var(--color-alert));
}
.gloss {
  background: linear-gradient(color-mix(in srgb, var(--color-parchment-card) 24%, transparent), transparent);
}
.value {
  text-shadow: 0 1px 3px var(--color-navy-950), 0 0 2px var(--color-navy-950);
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
  50% { filter: brightness(1.15) saturate(1.15); box-shadow: inset 1px 0 0 var(--color-parchment-card), 0 0 0.875rem var(--color-hp-temp); }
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

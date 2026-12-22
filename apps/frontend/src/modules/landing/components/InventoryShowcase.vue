<script setup lang="ts">
/**
 * The inventory feature as Arvel Merad's items in the sheet's look: what is equipped and what is
 * in the pack, the purse and the carrying load. It plays a small loop in which loot is taken in, a
 * healing potion is drunk, the dagger is equipped and put away again, the loot goes to another
 * character and a new potion is bought; weight, coins and load follow. Rows glide between the
 * groups (GSAP Flip), new ones slide in and gone ones out, pressed buttons spring, quantities and
 * coins jump. The visitor can equip and put away items and take the loot; the loop then stops and
 * leaves the list to them. With reduced motion nothing moves and the loop doesn't play by itself.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { MessageKey } from "@/core/i18n/keys";
import { Flip, gsap, motionEase, ScrollTrigger } from "@/core/motion/gsap";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import { useGsap } from "@/core/motion/useGsap";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CURRENCIES } from "@/core/rules/vocabulary";

import book from "../assets/items/book.webp";
import crystal from "../assets/items/crystal.webp";
import dagger from "../assets/items/dagger.webp";
import potion from "../assets/items/potion.webp";
import quarterstaff from "../assets/items/quarterstaff.webp";
import rations from "../assets/items/rations.webp";
import robe from "../assets/items/robe.webp";
import seal from "../assets/items/seal.webp";

const { t } = useAppI18n();
const { number } = useFormat();
const rules = useRuleLabels();

type Category = "weapon" | "gear" | "consumable" | "magic" | "treasure";
type ItemId = "quarterstaff" | "crystal" | "robe" | "potion" | "dagger" | "book" | "rations" | "seal";
type Item = {
  id: ItemId;
  category: Category;
  /** Weight of one piece in kg (5E 2024, metric edition). */
  weight: number;
  image: string;
};
type Held = { qty: number; equipped: boolean };
type Coin = (typeof CURRENCIES)[number];

/** In the sheet's order. */
const ITEMS: readonly Item[] = [
  { id: "quarterstaff", category: "weapon", weight: 2, image: quarterstaff },
  { id: "crystal", category: "gear", weight: 0.5, image: crystal },
  { id: "robe", category: "gear", weight: 2, image: robe },
  { id: "dagger", category: "weapon", weight: 0.5, image: dagger },
  { id: "book", category: "gear", weight: 2.5, image: book },
  { id: "potion", category: "magic", weight: 0.25, image: potion },
  { id: "seal", category: "treasure", weight: 0.25, image: seal },
  { id: "rations", category: "consumable", weight: 1, image: rations },
];

/** As on Arvel Merad's sheet in the example campaign, before the loot. */
const START: Partial<Record<ItemId, Held>> = {
  quarterstaff: { qty: 1, equipped: true },
  crystal: { qty: 1, equipped: true },
  robe: { qty: 1, equipped: true },
  dagger: { qty: 1, equipped: false },
  book: { qty: 1, equipped: false },
  potion: { qty: 2, equipped: false },
  rations: { qty: 5, equipped: false },
};
const COIN_COLOURS: Record<Coin, string> = {
  CP: "var(--color-coin-copper)",
  SP: "var(--color-coin-silver)",
  EP: "var(--color-coin-electrum)",
  GP: "var(--color-coin-gold)",
  PP: "var(--color-coin-platinum)",
};
/** Strength 8 × 7.5 kg. */
const CAPACITY = 60;
const HEALING = 7;
/** What the loot brings and a potion costs, so the loop ends where it began. */
const GOLD = 50;
const EVENT_MS = 2800;

const held = ref<Partial<Record<ItemId, Held>>>(structuredClone(START));
const coins = ref<Record<Coin, number>>({ CP: 0, SP: 12, EP: 0, GP: 73, PP: 0 });

type Entry = { kind: "group"; id: "equipped" | "carried" } | { kind: "item"; id: ItemId; item: Item; held: Held };
/** Both groups in one list, so a row can glide from one to the other. */
const entries = computed<Entry[]>(() => {
  const rows = ITEMS.flatMap((item) => {
    const entry = held.value[item.id];
    return entry ? [{ kind: "item" as const, id: item.id, item, held: entry }] : [];
  });
  return [
    { kind: "group", id: "equipped" },
    ...rows.filter((row) => row.held.equipped),
    { kind: "group", id: "carried" },
    ...rows.filter((row) => !row.held.equipped),
  ];
});

const load = computed(() => ITEMS.reduce((sum, item) => sum + item.weight * (held.value[item.id]?.qty ?? 0), 0));
const kg = (value: number) => number(value, { maximumFractionDigits: 2 });

/** The row that just changed, lit for a moment. */
const lit = ref<ItemId | null>(null);
const event = ref<{ key: number; icon: IconName; label: string; tone: "add" | "use" | "equip" | "give" } | null>(null);
const delta = ref<{ key: number; id: ItemId | "gold"; text: string } | null>(null);
let eventKey = 0;
/** Light and rising number end after a moment (also under reduced motion). */
const FLASH_MS = 1600;
let flashCall: gsap.core.Tween | undefined;

/** The button just pressed (by the visitor or by the loop): red for a moment, it gives and springs back. */
const PRESS_MS = 700;
const pressed = ref<ItemId | "add" | null>(null);
let pressCall: gsap.core.Tween | undefined;

const stage = ref<HTMLElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const list = ref<HTMLElement | null>(null);
const loadBar = ref<HTMLElement | null>(null);
const reduceMotion = useReducedMotion();

function press(id: ItemId | "add") {
  pressed.value = id;
  pressCall?.kill();
  pressCall = gsap.delayedCall(PRESS_MS / 1000, () => (pressed.value = null));
  const button = panel.value?.querySelector(`[data-press="${id}"]`);
  if (!button || reduceMotion.value) return;
  gsap
    .timeline()
    .to(button, { scale: 0.86, duration: 0.12, ease: motionEase("out") })
    .to(button, { scale: 1, duration: 0.6, ease: "elastic.out(1.2, 0.4)" });
}

function flash() {
  flashCall?.kill();
  flashCall = gsap.delayedCall(FLASH_MS / 1000, () => {
    lit.value = null;
    delta.value = null;
  });
}

const itemName = (id: ItemId) => t(`landing.inventory.items.${id}` as MessageKey);
const categoryName = (category: Category) => t(`landing.inventory.categories.${category}` as MessageKey);
// i18n-dynamic: landing.inventory.items.*, landing.inventory.categories.*, landing.inventory.groups.*

function announce(icon: IconName, label: string, tone: "add" | "use" | "equip" | "give", id: ItemId | null = null) {
  eventKey += 1;
  event.value = { key: eventKey, icon, label, tone };
  lit.value = id;
  delta.value = null;
  flash();
}

/** A number that changed jumps. */
function jump(selector: string) {
  const target = panel.value?.querySelector(selector);
  if (target && !reduceMotion.value) gsap.fromTo(target, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: motionEase("spring") });
}

function changeQty(id: ItemId, by: number) {
  const entry = held.value[id];
  if (!entry) return;
  entry.qty = Math.max(0, entry.qty + by);
  jump(`[data-qty="${id}"]`);
}

function changeGold(by: number) {
  coins.value.GP += by;
  delta.value = { key: eventKey, id: "gold", text: by > 0 ? `+${number(by)}` : `−${number(-by)}` };
  jump("[data-coin=GP]");
}

function takeLoot() {
  if (held.value.seal) return;
  press("add");
  held.value = { ...held.value, seal: { qty: 1, equipped: false } };
  announce("aktion-hinzufuegen", t("landing.inventory.events.loot", { item: itemName("seal"), gold: GOLD }), "add", "seal");
  changeGold(GOLD);
}

function giveLoot() {
  if (!held.value.seal) return;
  const rest = { ...held.value };
  delete rest.seal;
  held.value = rest;
  announce("ui-users", t("landing.inventory.events.give", { item: itemName("seal") }), "give");
}

function toggle(id: ItemId) {
  const entry = held.value[id];
  if (!entry) return;
  press(id);
  entry.equipped = !entry.equipped;
  const key = entry.equipped ? "landing.inventory.events.equipped" : "landing.inventory.events.unequipped";
  announce(entry.equipped ? "ui-shield" : "ui-check", t(key, { item: itemName(id) }), "equip", id);
}

function drinkPotion() {
  if (!held.value.potion?.qty) return;
  changeQty("potion", -1);
  announce("ui-heart", t("landing.inventory.events.potion", { n: HEALING }), "use", "potion");
  delta.value = { key: eventKey, id: "potion", text: t("landing.inventory.healing", { n: HEALING }) };
}

function buyPotion() {
  const entry = held.value.potion;
  if (entry) changeQty("potion", 1);
  else held.value = { ...held.value, potion: { qty: 1, equipped: false } };
  announce("orig-warenkorb", t("landing.inventory.events.bought", { item: itemName("potion"), gold: GOLD }), "add", "potion");
  changeGold(-GOLD);
}

// ---- The loop, while in view; it stops for good once the visitor takes over ------------------

const STORY: Array<() => void> = [takeLoot, drinkPotion, () => toggle("dagger"), giveLoot, () => toggle("dagger"), buyPotion];

let step = 0;
let stopped = false;
let next: gsap.core.Tween | undefined;

/** The next event of the loop; each one plans the one after it. */
function schedule() {
  next?.kill();
  next = gsap.delayedCall(EVENT_MS / 1000, () => {
    STORY[step % STORY.length]!();
    step += 1;
    schedule();
  });
}

function takeOver() {
  stopped = true;
  next?.kill();
  next = undefined;
}

function toggleByHand(id: ItemId) {
  takeOver();
  toggle(id);
}

function lootByHand() {
  takeOver();
  takeLoot();
}

// ---- Motion -----------------------------------------------------------------------------------

/** The carrying load as a bar, scaled instead of resized. */
function paintLoad(immediate: boolean) {
  if (!loadBar.value) return;
  const scaleX = Math.min(1, load.value / CAPACITY);
  if (immediate || reduceMotion.value) gsap.set(loadBar.value, { scaleX });
  else gsap.to(loadBar.value, { scaleX, duration: 0.8, ease: motionEase("out") });
}
watch(load, () => paintLoad(false));

/** When a row changes its group, every row glides from its old place to its new one (Flip). */
const order = () => entries.value.map((entry) => entry.id).join();
let before: Flip.FlipState | undefined;
const rowsIn = () => gsap.utils.toArray<HTMLElement>(list.value?.querySelectorAll(".entry:not(.row-leaving)") ?? []);
watch(order, () => (before = reduceMotion.value ? undefined : Flip.getState(rowsIn())), { flush: "pre" });
watch(
  order,
  () => {
    if (!before) return;
    Flip.from(before, { targets: rowsIn(), duration: 0.7, ease: motionEase("in-out") });
    before = undefined;
  },
  { flush: "post" },
);

/** New rows slide in from the right, rows that go slide out to the left while the others close up. */
function rowEnter(el: Element, done: () => void) {
  if (reduceMotion.value) return done();
  gsap.fromTo(
    el,
    { autoAlpha: 0, x: 60, scale: 0.94 },
    { autoAlpha: 1, x: 0, scale: 1, duration: 0.6, ease: motionEase("out"), clearProps: "transform,opacity,visibility", onComplete: done },
  );
}
function rowLeave(el: Element, done: () => void) {
  if (reduceMotion.value) return done();
  const row = el as HTMLElement;
  row.classList.add("row-leaving");
  gsap.set(row, { position: "absolute", top: row.offsetTop, left: 0, right: 0 });
  gsap.to(row, { autoAlpha: 0, x: -60, duration: 0.5, ease: motionEase("in-out"), onComplete: done });
}

/** The row that changed lights up and swells for a moment. */
watch(lit, async (id) => {
  if (!id || reduceMotion.value) return;
  await nextTick();
  const row = list.value?.querySelector(`[data-row="${id}"]`);
  if (!row) return;
  gsap
    .timeline()
    .fromTo(row, { scale: 1 }, { scale: 1.03, duration: 0.25, ease: motionEase("out") })
    .to(row, { scale: 1, duration: 0.5, ease: motionEase("spring") });
});

/** What a change brought rises beside its number and fades away upwards. */
function deltaEnter(el: Element, done: () => void) {
  if (reduceMotion.value) return done();
  gsap.fromTo(el, { autoAlpha: 0, y: 14, scale: 0.7 }, { autoAlpha: 1, y: 0, scale: 1.15, duration: 0.5, ease: motionEase("spring"), onComplete: done });
}
function deltaLeave(el: Element, done: () => void) {
  if (reduceMotion.value) return done();
  gsap.to(el, { autoAlpha: 0, y: -18, duration: 0.5, ease: motionEase("out"), onComplete: done });
}

/**
 * The loop plays while the list is in view and stops for good once the visitor takes over; with
 * reduced motion it doesn't play by itself.
 */
useGsap(stage, ({ reduced }) => {
  paintLoad(true);
  if (!reduced) {
    ScrollTrigger.create({
      trigger: stage.value,
      start: "top 70%",
      end: "bottom 30%",
      onToggle: (self) => {
        if (stopped) return;
        if (!self.isActive) next?.pause();
        else if (next) next.resume();
        else schedule();
      },
    });
  }
  return () => {
    next?.kill();
    next = undefined;
  };
});

onBeforeUnmount(() => {
  flashCall?.kill();
  pressCall?.kill();
});
</script>

<template>
  <div
    ref="stage"
    class="inventory-stage"
  >
    <!-- What just happened -->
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
          :key="event.key"
          class="event-chip"
          :class="`event-${event.tone}`"
        >
          <Icon
            :name="event.icon"
            :size="16"
          />
          {{ event.label }}
        </span>
      </Transition>
    </div>

    <section
      ref="panel"
      class="panel"
      :aria-label="t('landing.inventory.title')"
    >
      <header class="flex items-center gap-2 md:gap-3">
        <Icon
          name="orig-truhe"
          :size="24"
          class="shrink-0 text-gold"
        />
        <div class="min-w-0 flex-1">
          <p class="font-heading text-[1.125rem] leading-tight font-bold text-brand md:text-[1.25rem]">
            {{ t("landing.inventory.title") }}
          </p>
          <p class="truncate text-[0.8125rem] text-ink-2">
            {{ t("landing.inventory.owner") }}
          </p>
        </div>
        <BaseButton
          data-track="landing.inventory.add"
          size="sm"
          variant="secondary"
          icon="aktion-hinzufuegen"
          :disabled="!!held.seal && pressed !== 'add'"
          class="pressable add"
          :class="{ 'is-pressed': pressed === 'add' }"
          data-press="add"
          :aria-label="t('landing.inventory.add')"
          @click="lootByHand"
        >
          {{ t("landing.inventory.add") }}
        </BaseButton>
      </header>

      <div ref="list">
        <TransitionGroup
          tag="ul"
          :css="false"
          class="relative mt-2 flex flex-col gap-1.5 md:mt-3"
          @enter="rowEnter"
          @leave="rowLeave"
        >
          <template
            v-for="entry in entries"
            :key="entry.id"
          >
            <li
              v-if="entry.kind === 'group'"
              class="entry group-label"
              :data-row="entry.id"
            >
              {{ t(`landing.inventory.groups.${entry.id}`) }}
            </li>
            <li
              v-else
              class="entry row"
              :data-row="entry.id"
              :class="{ 'row-lit': lit === entry.id, 'row-equipped': entry.held.equipped }"
            >
              <img
                :src="entry.item.image"
                alt=""
                width="48"
                height="48"
                class="thumb"
              >
              <span class="min-w-0 flex-1">
                <span class="flex items-baseline gap-x-2 leading-tight">
                  <span class="truncate font-heading text-[0.875rem] font-bold text-heading md:text-[1rem]">{{ itemName(entry.id) }}</span>
                  <span
                    v-if="entry.held.qty > 1 || entry.id === 'potion'"
                    class="qty"
                  >×
                    <span
                      :data-qty="entry.id"
                      class="inline-block"
                    >{{ entry.held.qty }}</span>
                    <Transition
                      :css="false"
                      @enter="deltaEnter"
                      @leave="deltaLeave"
                    >
                      <span
                        v-if="delta && delta.id === entry.id"
                        :key="delta.key"
                        class="delta text-ok"
                        aria-hidden="true"
                      >{{ delta.text }}</span>
                    </Transition>
                  </span>
                </span>
                <span class="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.75rem] leading-tight text-ink-2 md:text-[0.8125rem]">
                  {{ categoryName(entry.item.category) }}
                  <span class="tabular-nums">{{ t("landing.inventory.weight", { weight: kg(entry.item.weight * entry.held.qty) }) }}</span>
                  <Badge
                    v-if="entry.item.category === 'magic'"
                    tone="gold"
                    class="magic"
                  >
                    {{ t("landing.inventory.magical") }}
                  </Badge>
                </span>
              </span>
              <BaseButton
                data-track="landing.inventory.equip"
                :data-track-detail="entry.id"
                size="xs"
                variant="secondary"
                class="pressable toggle"
                :class="{ 'is-pressed': pressed === entry.id }"
                :data-press="entry.id"
                :aria-label="t(entry.held.equipped ? 'landing.inventory.unequipItem' : 'landing.inventory.equipItem', { item: itemName(entry.id) })"
                @click="toggleByHand(entry.id)"
              >
                {{ t(entry.held.equipped ? "landing.inventory.unequip" : "landing.inventory.equip") }}
              </BaseButton>
              <Icon
                name="aktion-mehr"
                :size="16"
                class="more text-ink-2"
                aria-hidden="true"
              />
            </li>
          </template>
        </TransitionGroup>
      </div>

      <!-- Purse and carrying load follow what happens -->
      <div class="mt-3 grid gap-2 md:mt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] md:gap-3">
        <div class="sunk">
          <p class="sunk-title">
            <Icon
              name="ui-credit-card"
              :size="16"
              class="text-gold"
            />
            {{ t("landing.inventory.purse") }}
          </p>
          <dl class="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
            <div
              v-for="code in CURRENCIES"
              :key="code"
              class="relative flex items-center gap-1.5"
            >
              <dt
                class="coin"
                :style="{ '--coin': COIN_COLOURS[code] }"
              >
                {{ rules.currency(code) }}
              </dt>
              <dd
                :data-coin="code"
                class="font-semibold tabular-nums text-heading"
              >
                {{ number(coins[code]) }}
              </dd>
              <Transition
                v-if="code === 'GP'"
                :css="false"
                @enter="deltaEnter"
                @leave="deltaLeave"
              >
                <span
                  v-if="delta && delta.id === 'gold'"
                  :key="delta.key"
                  class="delta"
                  :class="delta.text.startsWith('−') ? 'text-danger' : 'text-ok'"
                  aria-hidden="true"
                >{{ delta.text }}</span>
              </Transition>
            </div>
          </dl>
        </div>
        <div class="sunk">
          <p class="sunk-title">
            <Icon
              name="ui-scale"
              :size="16"
              class="text-gold"
            />
            {{ t("landing.inventory.load") }}
          </p>
          <div class="bar mt-2.5">
            <span
              ref="loadBar"
              class="bar-fill"
            />
          </div>
          <p class="mt-1.5 text-[0.875rem] tabular-nums text-heading">
            {{ t("landing.inventory.loadValue", { load: kg(load), capacity: kg(CAPACITY) }) }}
          </p>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.inventory-stage {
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
.event-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 6px 14px;
  border: 1px solid;
  border-radius: 999px;
  font-size: 0.9375rem;
  font-weight: 600;
}
.event-add {
  border-color: var(--color-ok);
  background: var(--color-ok-soft);
  color: var(--color-ok);
}
.event-use {
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.event-equip {
  border-color: var(--color-gold);
  background: var(--color-navy-950);
  color: var(--color-gold-light);
}
.event-give {
  border-color: var(--color-violet);
  background: var(--color-violet-soft);
  color: var(--color-violet);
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

/* ---- The panel, in the sheet's look ---- */
.panel {
  padding: 16px;
  border: 1px solid var(--color-gold);
  border-radius: var(--radius-card);
  background: var(--color-parchment);
  box-shadow: var(--shadow-popover);
}
@media (min-width: 48rem) {
  .panel {
    padding: 20px 22px;
  }
}

.group-label {
  margin-top: 6px;
  padding-bottom: 3px;
  border-bottom: 1px solid var(--color-line);
  font-family: var(--font-heading);
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--color-heading);
}
.group-label:first-child {
  margin-top: 0;
}

.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 5px 10px 5px 6px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-card);
  background: var(--color-parchment-card);
}
.row-equipped {
  border-color: var(--color-gold);
}
.row-lit {
  animation: lit 1.6s ease;
}
@keyframes lit {
  0%,
  40% {
    border-color: var(--color-gold);
    box-shadow:
      0 0 0 2px var(--color-gold-light),
      0 0 18px color-mix(in srgb, var(--color-gold-light) 60%, transparent);
  }
}
.thumb {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border: 1px solid var(--color-line);
  border-radius: 4px;
  object-fit: cover;
}
.qty {
  position: relative;
  flex-shrink: 0;
  font-size: 0.875rem;
  color: var(--color-ink-2);
  white-space: nowrap;
}
.magic {
  font-size: 0.6875rem;
}
.toggle {
  min-width: 5.25rem;
}
.more {
  flex-shrink: 0;
}
/* Pressed buttons turn red for a moment; GSAP lets them give and spring back. */
.pressable {
  transition:
    background-color 0.3s ease,
    border-color 0.3s ease,
    color 0.3s ease;
}
.pressable.is-pressed {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: var(--color-parchment-card);
}

/* What a change brought, rising beside its number. */
.delta {
  position: absolute;
  bottom: 100%;
  left: 100%;
  margin-left: 4px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--color-parchment-card);
  box-shadow: var(--shadow-soft);
  white-space: nowrap;
  font-family: var(--font-heading);
  font-size: 0.9375rem;
  font-weight: 700;
  pointer-events: none;
}

.sunk {
  padding: 10px 14px 12px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-card);
  background: color-mix(in srgb, var(--color-parchment-card) 50%, var(--color-parchment));
}
.sunk-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-heading);
  font-size: 1rem;
  font-weight: 700;
  color: var(--color-brand);
}
.coin {
  display: flex;
  width: 1.75rem;
  height: 1.75rem;
  align-items: center;
  justify-content: center;
  border: 2px solid color-mix(in srgb, var(--coin) 65%, var(--color-navy-950));
  border-radius: 999px;
  background: radial-gradient(circle at 32% 28%, color-mix(in srgb, var(--coin) 55%, var(--color-parchment-card)), var(--coin) 65%);
  font-size: 0.5625rem;
  font-weight: 700;
  color: var(--color-navy-950);
}

.bar {
  position: relative;
  height: 10px;
  overflow: hidden;
  border: 1px solid var(--color-gold);
  border-radius: 999px;
  background: var(--color-parchment-card);
}
/* Scaled by GSAP to the share of the capacity. */
.bar-fill {
  position: absolute;
  inset: 0;
  background: var(--color-gold);
  transform-origin: 0 50%;
  transform: scaleX(0);
}

/*
 * Phones: everything tighter, so the whole list fits on one screen and every change stays in
 * sight; the add button keeps only its icon, the menu sign goes.
 */
@media (max-width: 47.99rem) {
  .panel {
    padding: 10px 12px 12px;
  }
  .add :deep(span) {
    display: none;
  }
  .row {
    gap: 8px;
    min-height: 46px;
    padding: 3px 8px 3px 4px;
  }
  .thumb {
    width: 36px;
    height: 36px;
  }
  .toggle {
    min-width: 4.5rem;
  }
  .more {
    display: none;
  }
  .event-row {
    min-height: 32px;
    margin-bottom: 8px;
  }
  .event-chip {
    padding: 4px 12px;
    font-size: 0.875rem;
  }
}
:root[data-reduced-motion] .row-lit {
  animation: none;
}
</style>

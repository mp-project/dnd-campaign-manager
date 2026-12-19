<script setup lang="ts">
/**
 * Motion tokens read straight from main.css and the transition classes of the app UI, each with a
 * small demo, and the central effects with their switch. Reduced motion (system or `data-reduced-motion`) makes every demo jump.
 */
import { onBeforeUnmount, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { loadMotion } from "@/core/motion/effects";
import { MOTION_EFFECTS, type MotionEffect, motionConfig } from "@/core/motion/effects/config";
import type { PresenceEffect } from "@/core/motion/effects/plain";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import themeCss from "@/styles/main.css?raw";

import ShowcaseComponent from "./ShowcaseComponent.vue";
import ShowcaseSection from "./ShowcaseSection.vue";
import ShowcaseVariant from "./ShowcaseVariant.vue";

const tokens = [...themeCss.matchAll(/--motion-(duration|ease)-([\w-]+):\s*([^;]+);/g)].map((match) => ({
  kind: match[1]!,
  name: `--motion-${match[1]}-${match[2]}`,
  value: match[3]!.trim(),
}));
const durations = tokens.filter((token) => token.kind === "duration");
const easings = tokens.filter((token) => token.kind === "ease");

const reduced = useReducedMotion();
const moved = ref(false);
const transitions = ["fade", "slide-left", "slide-right", "slide-up"] as const;
const shown = ref<Record<(typeof transitions)[number], boolean>>({
  fade: true,
  "slide-left": true,
  "slide-right": true,
  "slide-up": true,
});

const before = { style: motionConfig.style, off: [...motionConfig.off] };
const slow = ref(false);
async function setSlow(value: boolean): Promise<void> {
  slow.value = value;
  const { gsap } = await import("@/core/motion/gsap");
  gsap.globalTimeline.timeScale(value ? 0.2 : 1);
}
async function setStyle(style: "flow" | "plain"): Promise<void> {
  if (style === "flow") await loadMotion();
  motionConfig.style = style;
}
function toggleEffect(effect: MotionEffect): void {
  motionConfig.off = motionConfig.off.includes(effect)
    ? motionConfig.off.filter((other) => other !== effect)
    : [...motionConfig.off, effect];
}
onBeforeUnmount(() => {
  Object.assign(motionConfig, before);
  if (slow.value) void setSlow(false);
});

const presences: PresenceEffect[] = ["menu", "popover", "sheet", "navPanel", "group", "toast", "note", "backdrop"];
const present = ref<Partial<Record<PresenceEffect, boolean>>>({});
</script>

<template>
  <ShowcaseSection
    id="motion"
    title="Bewegung"
    description="Dauern und Easings aus src/styles/main.css (--motion-*), Transition-Klassen für Vue <Transition>. Reduzierte Bewegung (System oder Benutzereinstellung) setzt data-reduced-motion auf <html>."
  >
    <ShowcaseComponent
      name="Tokens"
      :description="`Reduzierte Bewegung aktiv: ${reduced ? 'ja' : 'nein'}`"
    >
      <ShowcaseVariant
        label="Dauern"
        wide
      >
        <div class="flex w-full flex-col gap-2">
          <div
            v-for="token in durations"
            :key="token.name"
            class="flex items-center gap-3"
          >
            <code class="w-56 shrink-0 text-[0.8125rem]">{{ token.name }}</code>
            <span class="meta w-14 shrink-0">{{ token.value }}</span>
            <span class="relative h-3 flex-1 overflow-hidden rounded-control bg-parchment-sunk [container-type:inline-size]">
              <span
                class="absolute inset-y-0 left-0 w-6 rounded-control bg-primary"
                :style="{
                  transform: moved ? 'translateX(calc(100cqw - 1.5rem))' : 'none',
                  transition: `transform var(${token.name}) var(--motion-ease-out)`,
                }"
              />
            </span>
          </div>
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Easings (Dauer slow)"
        wide
      >
        <div class="flex w-full flex-col gap-2">
          <div
            v-for="token in easings"
            :key="token.name"
            class="flex items-center gap-3"
          >
            <code class="w-56 shrink-0 text-[0.8125rem]">{{ token.name }}</code>
            <span class="relative h-3 flex-1 overflow-hidden rounded-control bg-parchment-sunk [container-type:inline-size]">
              <span
                class="absolute inset-y-0 left-0 w-6 rounded-control bg-gold"
                :style="{
                  transform: moved ? 'translateX(calc(100cqw - 1.5rem))' : 'none',
                  transition: `transform var(--motion-duration-slow) var(${token.name})`,
                }"
              />
            </span>
          </div>
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant label="Abspielen">
        <BaseButton
          size="sm"
          @click="moved = !moved"
        >
          Bewegen
        </BaseButton>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="Effekte"
      description="MotionPresence und die übrigen Effekte aus @/core/motion/effects; der Schalter steht in effects/config.ts. Hier gilt er nur, solange diese Seite offen ist."
    >
      <ShowcaseVariant label="Stil">
        <div class="flex flex-wrap gap-2">
          <BaseButton
            size="sm"
            :variant="motionConfig.style === 'flow' ? 'primary' : 'secondary'"
            @click="setStyle('flow')"
          >
            Fluss
          </BaseButton>
          <BaseButton
            size="sm"
            :variant="motionConfig.style === 'plain' ? 'primary' : 'secondary'"
            @click="setStyle('plain')"
          >
            Schlicht
          </BaseButton>
          <BaseButton
            size="sm"
            variant="secondary"
            @click="setSlow(!slow)"
          >
            {{ slow ? "Normale Geschwindigkeit" : "Zeitlupe" }}
          </BaseButton>
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Einzelne Effekte abschalten"
        wide
      >
        <div class="flex flex-wrap gap-2">
          <BaseButton
            v-for="effect in MOTION_EFFECTS"
            :key="effect"
            size="sm"
            :variant="motionConfig.off.includes(effect) ? 'ghost' : 'secondary'"
            :aria-pressed="!motionConfig.off.includes(effect)"
            @click="toggleEffect(effect)"
          >
            {{ effect }}
          </BaseButton>
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant
        v-for="effect in presences"
        :key="effect"
        :label="`MotionPresence ${effect}`"
      >
        <div class="flex w-full items-start gap-3">
          <BaseButton
            size="sm"
            @click="present[effect] = !present[effect]"
          >
            Umschalten
          </BaseButton>
          <div class="h-20 flex-1 overflow-hidden rounded-control border border-line p-2">
            <MotionPresence :effect="effect">
              <div
                v-if="present[effect]"
                class="rounded-control bg-parchment-sunk p-3"
              >
                <code class="text-[0.8125rem]">{{ effect }}</code>
              </div>
            </MotionPresence>
          </div>
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="Transitions"
      description="<Transition name=&quot;…&quot;> die Klassen des schlichten Stils"
    >
      <ShowcaseVariant
        v-for="name in transitions"
        :key="name"
        :label="name"
      >
        <div class="flex w-full items-center gap-3">
          <BaseButton
            size="sm"
            @click="shown[name] = !shown[name]"
          >
            Umschalten
          </BaseButton>
          <div class="relative h-14 flex-1 overflow-hidden rounded-control border border-line">
            <Transition :name="name">
              <div
                v-if="shown[name]"
                class="absolute inset-0 flex items-center justify-center bg-parchment-card"
              >
                <code class="text-[0.8125rem]">.{{ name }}</code>
              </div>
            </Transition>
          </div>
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>
  </ShowcaseSection>
</template>

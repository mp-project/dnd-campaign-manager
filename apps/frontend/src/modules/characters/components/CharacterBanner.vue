<script setup lang="ts">
/**
 * The head of a character's sheet and of its pages at the game table (`compact`): a dark banner in
 * the glow of the class with its drawing, the portrait in a gold frame, name, species, background
 * and classes, and the level (`CharacterProgress`).
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import LayeredDrawing from "@/components/base/LayeredDrawing.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import type { AssetCover } from "@/modules/media/api";

import type { FullCharacter } from "../api";
import { classLookOf } from "../classLook";
import { classLineOf } from "../model";
import type { useCharacterProgress } from "../progressEditing";
import CharacterPortrait from "./CharacterPortrait.vue";
import CharacterProgress from "./CharacterProgress.vue";

const props = defineProps<{
  campaignId: string;
  character: FullCharacter;
  cover: AssetCover | null;
  /** The player's name, or that there is none. */
  player: string;
  progress: ReturnType<typeof useCharacterProgress>;
  choicesTo: RouteLocationRaw;
  compact?: boolean;
  /** Given, the portrait is a button with this name. */
  portraitLabel?: string;
}>();
const emit = defineEmits<{ portrait: [] }>();
defineSlots<{ name?(): unknown; actions?(): unknown }>();

const look = computed(() => classLookOf(props.character));
const origin = computed(() => [props.character.named.species?.name, props.character.named.background?.name].filter(Boolean).join(" · "));
</script>

<template>
  <header
    class="banner @container relative isolate overflow-hidden rounded-card border border-gold bg-navy-950 text-parchment"
    :style="{ '--glow': look.glow }"
  >
    <svg
      class="art pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-auto max-w-none opacity-25"
      :class="!compact && '@2xl:opacity-45'"
      viewBox="70 0 170 120"
      preserveAspectRatio="xMaxYMid meet"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <LayeredDrawing :drawing="look.drawing" />
    </svg>
    <div
      class="flex items-center gap-4"
      :class="compact ? 'p-4' : 'p-4 @lg:gap-6 @lg:p-6'"
    >
      <component
        :is="portraitLabel ? 'button' : 'span'"
        :type="portraitLabel ? 'button' : undefined"
        :aria-label="portraitLabel"
        :title="portraitLabel"
        class="portrait relative shrink-0 rounded-card"
        :class="portraitLabel && 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-light'"
        @click="portraitLabel && emit('portrait')"
      >
        <CharacterPortrait
          :campaign-id="campaignId"
          :name="character.name"
          :cover="cover"
          variant="display"
          :size="compact ? 72 : 136"
          :class="!compact && '@max-lg:size-20!'"
        />
      </component>
      <div class="min-w-0 flex-1">
        <div class="min-w-0">
          <h1
            class="font-heading leading-tight font-bold text-parchment-card"
            :class="compact ? 'text-[1.375rem]' : 'text-[1.5rem] @lg:text-[2.125rem]'"
          >
            {{ character.name }}
            <slot name="name" />
            <StatusBadge
              v-if="character.status !== 'ACTIVE'"
              :status="character.status"
              class="ml-2 align-middle"
            />
          </h1>
          <p class="mt-0.5 font-semibold text-gold-light">
            {{ classLineOf(character.named) }}
          </p>
          <p class="text-[0.9375rem] text-parchment/80">
            {{ [origin, player].filter(Boolean).join(" · ") }}
          </p>
        </div>
        <div
          v-if="!compact"
          class="mt-4 hidden flex-wrap items-center gap-x-4 gap-y-3 @lg:flex"
        >
          <CharacterProgress
            class="min-w-0 flex-1"
            :campaign-id="campaignId"
            :character="character"
            :progress="progress"
            :choices-to="choicesTo"
          />
          <div
            v-if="$slots.actions"
            class="flex flex-wrap items-center gap-3"
          >
            <slot name="actions" />
          </div>
        </div>
      </div>
    </div>
    <CharacterProgress
      class="border-t border-gold/35 px-4"
      :class="compact ? 'py-2' : 'py-3 @lg:hidden'"
      :compact="compact"
      :campaign-id="campaignId"
      :character="character"
      :progress="progress"
      :choices-to="choicesTo"
    />
    <div
      v-if="$slots.actions && !compact"
      class="flex flex-col gap-2 px-4 pb-4 @lg:hidden"
    >
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.banner {
  background-image:
    radial-gradient(120% 150% at 100% 0%, color-mix(in srgb, var(--glow) 62%, transparent), transparent 62%),
    radial-gradient(70% 120% at 0% 100%, color-mix(in srgb, var(--glow) 26%, transparent), transparent 70%);
  box-shadow: inset 0 0 0 4px var(--color-navy-950), inset 0 0 0 5px color-mix(in srgb, var(--color-gold) 55%, transparent), var(--shadow-soft);
}
.art {
  --art-ink: var(--color-gold-light);
  --art-ground: color-mix(in srgb, var(--glow) 40%, var(--color-navy-950));
  --art-accent: color-mix(in srgb, var(--color-gold-light) 60%, var(--color-parchment));
  color: var(--art-ink);
}
.portrait {
  box-shadow: 0 0 0 2px var(--color-gold-light), 0 0 0 5px var(--color-navy-950), 0 0 0 6px var(--color-gold), 0 0 1.75rem color-mix(in srgb, var(--glow) 75%, transparent);
  transition: box-shadow var(--motion-duration-base) var(--motion-ease-out);
}
button.portrait:hover {
  box-shadow: 0 0 0 2px var(--color-gold-bright), 0 0 0 5px var(--color-navy-950), 0 0 0 7px var(--color-gold-light), 0 0 2.5rem var(--glow);
}
</style>

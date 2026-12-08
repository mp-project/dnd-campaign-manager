<script setup lang="ts">
/**
 * A motto under the title of the sign-in pages: starts with a random one and changes every few
 * seconds (fading only without reduced motion). Decoration: the change is not announced. The
 * change can be paused (WCAG 2.2.2: content that changes on its own needs a way to stop it).
 */
import { onBeforeUnmount, onMounted, ref } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { gsap } from "@/core/motion/gsap";

const props = withDefaults(defineProps<{ intervalMs?: number }>(), { intervalMs: 8000 });
const { t } = useAppI18n();

const QUOTES: readonly MessageKey[] = [
  "auth.shell.quotes.place",
  "auth.shell.quotes.decision",
  "auth.shell.quotes.steps",
  "auth.shell.quotes.dice",
  "auth.shell.quotes.deeds",
  "auth.shell.quotes.nextAdventure",
  "auth.shell.quotes.newStories",
];

const index = ref(Math.floor(Math.random() * QUOTES.length));
const paused = ref(false);
let next: gsap.core.Tween | undefined;

/** The next change; each one plans the one after it. */
function schedule(): void {
  next?.kill();
  next = gsap.delayedCall(props.intervalMs / 1000, () => {
    index.value = (index.value + 1) % QUOTES.length;
    schedule();
  });
}

function togglePause(): void {
  paused.value = !paused.value;
  if (paused.value) next?.pause();
  else next?.resume();
}

onMounted(schedule);
onBeforeUnmount(() => next?.kill());
</script>

<template>
  <p class="-mt-3 mb-4 flex items-center justify-center gap-1 text-center text-[0.9375rem] text-ink-2 italic">
    <Transition
      name="fade"
      mode="out-in"
    >
      <span
        :key="index"
        data-testid="quote"
      >{{ t(QUOTES[index]!) }}</span>
    </Transition>
    <IconButton
      :icon="paused ? 'ui-play' : 'ui-pause'"
      :label="paused ? t('auth.shell.resumeQuotes') : t('auth.shell.pauseQuotes')"
      size="xs"
      :icon-size="12"
      data-testid="quote-pause"
      @click="togglePause"
    />
  </p>
</template>

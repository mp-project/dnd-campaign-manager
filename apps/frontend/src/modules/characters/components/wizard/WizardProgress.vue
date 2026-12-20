<script setup lang="ts">
/**
 * Where the wizard stands: the numbered steps with their state, the ones visited lead back there. In
 * narrow places only the open step is named, above a bar with a part per step.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { ShownStep, WizardStep } from "../../wizardSteps";

const props = defineProps<{ steps: readonly ShownStep[] }>();
const emit = defineEmits<{ go: [step: WizardStep] }>();

const { t } = useAppI18n();
const current = computed(() => props.steps.findIndex((step) => step.state === "current"));
const TONE = {
  current: "border-primary bg-primary text-parchment-card",
  done: "border-ok bg-ok-soft text-ok",
  open: "border-warn bg-warn-soft text-warn",
  ahead: "border-line bg-parchment-card text-ink-3",
} as const;
const BAR = { current: "bg-primary", done: "bg-ok", open: "bg-warn", ahead: "bg-line" } as const;
</script>

<template>
  <nav
    class="@container"
    :aria-label="t('common.steps.progress')"
  >
    <div class="@3xl:hidden">
      <p class="flex items-baseline justify-between gap-3">
        <span class="font-heading text-[1.125rem] font-bold text-heading">{{ steps[current]?.label }}</span>
        <span class="meta shrink-0">{{ t("characters.guide.stepOf", { step: current + 1, total: steps.length }) }}</span>
      </p>
      <div
        class="mt-2 flex gap-1"
        aria-hidden="true"
      >
        <span
          v-for="step in steps"
          :key="step.id"
          class="h-1.5 flex-1 rounded-full transition-colors"
          :class="BAR[step.state]"
        />
      </div>
    </div>
    <ol class="hidden @3xl:flex">
      <li
        v-for="(step, index) in steps"
        :key="step.id"
        class="relative flex flex-1 justify-center"
        :aria-current="step.state === 'current' ? 'step' : undefined"
      >
        <span
          v-if="index"
          class="absolute top-4.5 right-1/2 left-[-50%] h-px"
          :class="step.state === 'ahead' ? 'bg-line' : 'bg-gold'"
          aria-hidden="true"
        />
        <button
          type="button"
          class="relative z-1 flex flex-col items-center gap-1.5 rounded-control px-1 enabled:cursor-pointer enabled:hover:text-brand"
          :disabled="!step.reachable || step.state === 'current'"
          @click="emit('go', step.id)"
        >
          <span
            class="num flex size-9 items-center justify-center rounded-full border font-heading text-[0.9375rem] transition-colors"
            :class="TONE[step.state]"
          >
            <Icon
              v-if="step.state === 'done'"
              name="ui-check"
              :size="18"
            />
            <template v-else>{{ index + 1 }}</template>
          </span>
          <span
            class="text-[0.875rem] leading-tight"
            :class="step.state === 'current' ? 'font-semibold text-heading' : 'text-ink-2'"
          >{{ step.label }}</span>
          <span
            v-if="step.state === 'open'"
            class="sr-only"
          >{{ t("characters.choices.open") }}</span>
        </button>
      </li>
    </ol>
  </nav>
</template>

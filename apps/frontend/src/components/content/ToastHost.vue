<script setup lang="ts">
/**
 * Shows the toasts of `useToast` (one instance in `App.vue`): bottom centre, on mobile above the
 * bottom bar. A polite live region reads each one out once; hovering or focusing a toast stops its
 * timer, leaving starts it again. The action runs once and closes the toast.
 */
import { onBeforeUnmount } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CloseButton from "@/components/base/CloseButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import { type Toast, type ToastTone, useToast } from "@/core/ui/toast";

const { t } = useAppI18n();
const { toasts, dismiss } = useToast();

const TONE_ICON: Record<ToastTone, IconName> = { ok: "ui-check-circle", info: "ui-info", danger: "ui-alert" };
const TONE_CLASS: Record<ToastTone, string> = { ok: "text-online", info: "text-gold-light", danger: "text-alert" };

// Timers per toast; held while the pointer or focus is on it.
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function start(toast: Toast): void {
  stop(toast.id);
  timers.set(
    toast.id,
    setTimeout(() => dismiss(toast.id), toast.duration),
  );
}
function stop(id: number): void {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
}
function close(id: number): void {
  stop(id);
  dismiss(id);
}
function act(toast: Toast): void {
  close(toast.id);
  void toast.action?.run();
}
/** Starts the timer of a toast once it is shown (the directive below calls it on mount). */
const vTimed = { mounted: (_el: HTMLElement, binding: { value: Toast }) => start(binding.value) };

onBeforeUnmount(() => timers.forEach((timer) => clearTimeout(timer)));
</script>

<template>
  <Teleport to="body">
    <div
      role="status"
      aria-live="polite"
      data-overlay-keep
      class="pointer-events-none fixed inset-x-0 bottom-20 z-80 flex flex-col items-center gap-2 px-4 md:bottom-6"
    >
      <TransitionGroup name="fade">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          v-timed="toast"
          class="toast pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-card bg-navy-900 py-2 pr-2 pl-4 text-parchment shadow-soft"
          @mouseenter="stop(toast.id)"
          @mouseleave="start(toast)"
          @focusin="stop(toast.id)"
          @focusout="start(toast)"
        >
          <Icon
            :name="TONE_ICON[toast.tone]"
            :size="20"
            class="shrink-0"
            :class="TONE_CLASS[toast.tone]"
          />
          <p class="min-w-0 flex-1 py-1.5">
            {{ toast.message }}
          </p>
          <BaseButton
            v-if="toast.action"
            variant="outline-gold"
            size="sm"
            data-track="toast.action"
            @click="act(toast)"
          >
            {{ toast.action.label }}
          </BaseButton>
          <CloseButton
            class="shrink-0 text-parchment"
            :label="t('common.actions.close')"
            @click="close(toast.id)"
          />
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

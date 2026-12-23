<script setup lang="ts">
/**
 * Shows the toasts of `useToast` (one instance in `App.vue`): bottom centre, on mobile above the
 * bottom bar, above the actions of an open editor. A polite live region reads each one out once; hovering or focusing a toast stops its
 * timer, leaving starts it again. The action runs once and closes the toast. With motion a toast
 * shows the time it has left, can be swiped away, and the others glide when one comes or goes. A
 * toast with `progress` shows a bar; one without `duration` stays until it is updated or closed,
 * and its time starts once an update gives it one.
 */
import { nextTick, onBeforeUnmount, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CloseButton from "@/components/base/CloseButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import { useFlow } from "@/core/motion/effects";
import { type Toast, type ToastTone, useToast } from "@/core/ui/toast";

const { t } = useAppI18n();
const { toasts, dismiss } = useToast();

const TONE_ICON: Record<ToastTone, IconName> = { ok: "ui-check-circle", info: "ui-info", danger: "ui-alert" };
const TONE_CLASS: Record<ToastTone, string> = { ok: "text-online", info: "text-gold-light", danger: "text-alert" };

// Timers per toast; held while the pointer or focus is on it.
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function start(toast: Toast): void {
  stop(toast.id);
  if (toast.duration === null) return;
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
const host = ref<HTMLElement>();
const held = ref<number | null>(null);
const flow = useFlow(() => "toast");
const dragging = useFlow(() => "drag");
const shown = () => [...(host.value?.querySelectorAll<HTMLElement>(".toast") ?? [])];
const staying = () => shown().filter((element) => !element.hasAttribute("data-motion-leaving"));

watch(
  () => toasts.value.length,
  (count, before) => {
    if (count <= before || !flow.value) return;
    if (!host.value) return;
    const glide = flow.value.captureList(host.value, staying());
    void nextTick(() => glide(staying().slice(0, -1)));
  },
);

function onEnter(element: Element, done: () => void): void {
  if (flow.value) flow.value.enter("toast", element as HTMLElement, {}, done);
  else done();
}
function onLeave(element: Element, done: () => void): void {
  const engine = flow.value;
  if (!engine) return done();
  engine.leave("toast", element as HTMLElement, {}, () => engine.reflow(staying(), done));
}

function hold(toast: Toast): void {
  stop(toast.id);
  held.value = toast.id;
}
function release(toast: Toast): void {
  held.value = null;
  start(toast);
}
function pull(toast: Toast, event: PointerEvent): void {
  if ((event.target as HTMLElement).closest("button")) return;
  dragging.value?.drag(event, {
    panel: event.currentTarget as HTMLElement,
    axis: "x",
    toward: "both",
    onDismiss: () => close(toast.id),
  });
}

/** Starts the timer of a toast once it is shown, and again when an update changes its time. */
const vTimed = {
  mounted: (_el: HTMLElement, binding: { value: Toast }) => start(binding.value),
  updated: (_el: HTMLElement, binding: { value: Toast; oldValue?: Toast | null }) => {
    if (binding.value.duration !== binding.oldValue?.duration && held.value !== binding.value.id) start(binding.value);
  },
};

onBeforeUnmount(() => timers.forEach((timer) => clearTimeout(timer)));
</script>

<template>
  <Teleport to="body">
    <div
      ref="host"
      role="status"
      aria-live="polite"
      data-overlay-keep
      class="pointer-events-none fixed inset-x-0 bottom-20 z-80 flex flex-col items-center gap-2 px-4 md:bottom-6 md:in-[body:has([data-editor-footer])]:bottom-24"
    >
      <TransitionGroup v-bind="flow ? { css: false, onEnter, onLeave } : { name: 'fade' }">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          v-timed="toast"
          class="toast pointer-events-auto relative flex w-full max-w-md items-center gap-3 rounded-card bg-navy-900 py-2 pr-2 pl-4 text-parchment shadow-soft"
          :class="dragging && 'touch-pan-y'"
          @mouseenter="hold(toast)"
          @mouseleave="release(toast)"
          @focusin="hold(toast)"
          @focusout="release(toast)"
          @pointerdown="pull(toast, $event)"
        >
          <Icon
            :name="TONE_ICON[toast.tone]"
            :size="20"
            class="shrink-0"
            :class="TONE_CLASS[toast.tone]"
          />
          <div class="min-w-0 flex-1 py-1.5">
            <p>{{ toast.message }}</p>
            <div
              v-if="toast.progress !== undefined"
              class="mt-1.5 flex items-center gap-2"
            >
              <div
                class="h-1.5 flex-1 overflow-hidden rounded-full bg-navy-700"
                role="progressbar"
                :aria-valuenow="Math.round(toast.progress * 100)"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="toast.message"
              >
                <div
                  class="h-full rounded-full bg-gold-light transition-[width]"
                  :style="{ width: `${Math.round(toast.progress * 100)}%` }"
                />
              </div>
              <span class="num text-[0.8125rem] text-parchment/80">{{ Math.round(toast.progress * 100) }} %</span>
            </div>
          </div>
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
          <span
            v-if="flow && held !== toast.id && toast.duration !== null"
            :key="toast.duration"
            class="toast-life"
            :style="{ animationDuration: `${toast.duration}ms` }"
            aria-hidden="true"
          />
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * Modal dialog (confirmations, taking content over …). Bottom sheet on mobile, centered on desktop.
 * Esc and a click on the backdrop close it; focus moves into the dialog, stays there (Tab wraps)
 * and goes back afterwards. It joins the overlay stack (`useOverlay`): Escape closes only the top
 * overlay, and the page behind is inert. While `busy` (its action runs) nothing closes it, so the
 * result or error of the action stays in view.
 * `fullOnMobile`: on mobile a full-screen page anchored at the top instead of a bottom sheet, as tall
 * as the room above the on-screen keyboard (search palette).
 */
import { computed, nextTick, ref, watch } from "vue";

import CloseButton from "@/components/base/CloseButton.vue";
import { useOverlay } from "@/core/ui/overlayStack";
import { useVisualViewportHeight } from "@/core/ui/visualViewport";

const open = defineModel<boolean>({ default: false });
const props = withDefaults(
  defineProps<{ title: string; width?: string; closeLabel?: string; busy?: boolean; fullOnMobile?: boolean }>(),
  { width: "560px", closeLabel: undefined },
);
defineSlots<{ default(): unknown; footer?(): unknown; actions?(): unknown }>();

const dialog = ref<HTMLElement>();
let returnFocus: HTMLElement | null = null;

function close(): void {
  if (!props.busy) open.value = false;
}

useOverlay({ element: () => dialog.value, onEscape: close, open: () => open.value });

const viewportHeight = useVisualViewportHeight(() => open.value && props.fullOnMobile);
const dialogStyle = computed(() => ({
  maxWidth: props.width,
  ...(props.fullOnMobile ? { "--modal-height": viewportHeight.value ? `${viewportHeight.value}px` : "100dvh" } : {}),
}));

watch(open, async (isOpen) => {
  if (isOpen) {
    returnFocus = document.activeElement as HTMLElement | null;
    await nextTick();
    const field = dialog.value?.querySelector<HTMLElement>("input, select, textarea, [autofocus]");
    // The dialog may still be moving in; focusing must not scroll the page behind it.
    if (field) field.focus({ preventScroll: true });
    else dialog.value?.focus({ preventScroll: true });
  } else {
    returnFocus?.focus?.();
  }
}, { immediate: true });
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-70 flex justify-center bg-navy-950/60 p-0 md:items-center md:p-6"
        :class="fullOnMobile ? 'items-start' : 'items-end'"
        @click.self="close"
      >
        <div
          ref="dialog"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          :aria-busy="busy || undefined"
          tabindex="-1"
          class="parchment on-parchment frame-double w-full overflow-y-auto p-5 md:max-h-[92dvh] md:rounded-card md:p-6"
          :class="fullOnMobile ? 'h-(--modal-height) md:h-auto' : 'max-h-[92dvh] rounded-t-card'"
          :style="dialogStyle"
        >
          <div class="mb-4 flex items-start gap-3">
            <h2 class="section-title flex-1 text-[1.5rem]!">{{ title }}</h2>
            <!-- Further buttons of the head, before closing (e.g. pinning a peek). -->
            <slot name="actions" />
            <CloseButton
              :label="closeLabel"
              :disabled="busy"
              @click="close"
            />
          </div>
          <slot />
          <div
            v-if="$slots.footer"
            class="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-4 md:flex-row md:justify-between"
          >
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

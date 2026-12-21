<script setup lang="ts">
/**
 * Modal dialog (confirmations, taking content over …). Bottom sheet on mobile, centered on desktop.
 * Esc and a click on the backdrop close it; focus moves into the dialog, stays there (Tab wraps)
 * and goes back afterwards. It joins the overlay stack (`useOverlay`): Escape closes only the top
 * overlay, and the page behind is inert. While `busy` (its action runs) nothing closes it, so the
 * result or error of the action stays in view.
 * `fullOnMobile`: on mobile a full-screen page anchored at the top instead of a bottom sheet, as tall
 * as the room above the on-screen keyboard (search palette).
 * The head with the close button stays in view while the contents scroll.
 * `stickyFooter`: the footer stays in view while a long content scrolls.
 */
import { computed, nextTick, ref, watch } from "vue";

import CloseButton from "@/components/base/CloseButton.vue";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { useFlow } from "@/core/motion/effects";
import { useOverlay } from "@/core/ui/overlayStack";
import { useVisualViewportHeight } from "@/core/ui/visualViewport";

const open = defineModel<boolean>({ default: false });
const props = withDefaults(
  defineProps<{ title: string; width?: string; closeLabel?: string; busy?: boolean; fullOnMobile?: boolean; stickyFooter?: boolean }>(),
  { width: "560px", closeLabel: undefined },
);
defineSlots<{ default(): unknown; footer?(): unknown; actions?(): unknown }>();

const dialog = ref<HTMLElement>();
/** Contents run below the head, which then needs a ground of its own. */
const scrolled = ref(false);
let returnFocus: HTMLElement | null = null;

function close(): void {
  if (!props.busy) open.value = false;
}

useOverlay({ element: () => dialog.value, onEscape: close, open: () => open.value });

const dragging = useFlow(() => "drag");
/** Phones: the sheet can be pulled down at its head. */
function pull(event: PointerEvent): void {
  if (!dragging.value || props.fullOnMobile || !dialog.value || window.innerWidth >= 768) return;
  if ((event.target as HTMLElement).closest("button, a, input")) return;
  const backdrop = dialog.value.parentElement?.querySelector<HTMLElement>('[data-motion="backdrop"]') ?? null;
  dragging.value.drag(event, { panel: dialog.value, axis: "y", toward: 1, backdrop, onDismiss: close });
}

const viewportHeight = useVisualViewportHeight(() => open.value && props.fullOnMobile);
const dialogStyle = computed(() => ({
  maxWidth: props.width,
  ...(props.fullOnMobile ? { "--modal-height": viewportHeight.value ? `${viewportHeight.value}px` : "100dvh" } : {}),
}));

watch(open, async (isOpen) => {
  if (isOpen) {
    returnFocus = document.activeElement as HTMLElement | null;
    await nextTick();
    const field = dialog.value?.querySelector<HTMLElement>("input, form [role=combobox], textarea, [autofocus]");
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
    <MotionPresence
      effect="dialog"
      appear="flow"
      farewell
    >
      <div
        v-if="open"
        class="fixed inset-0 z-70 flex justify-center p-0 md:items-center md:p-6"
        :class="fullOnMobile ? 'items-start' : 'items-end'"
        @click.self="close"
      >
        <div
          class="pointer-events-none absolute inset-0 bg-navy-950/60"
          data-motion="backdrop"
          aria-hidden="true"
        />
        <div
          ref="dialog"
          data-motion="panel"
          :data-motion-full="fullOnMobile || undefined"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          :aria-busy="busy || undefined"
          tabindex="-1"
          class="parchment on-parchment frame-double relative w-full overflow-y-auto p-5 md:max-h-[92dvh] md:rounded-card md:p-6"
          :class="fullOnMobile ? 'h-(--modal-height) md:h-auto' : 'max-h-[92dvh] rounded-t-card'"
          :style="dialogStyle"
          @scroll.passive="scrolled = ($event.target as HTMLElement).scrollTop > 4"
        >
          <div
            v-if="dragging && !fullOnMobile"
            class="-mx-5 -mt-5 flex touch-none justify-center pt-3 pb-2 md:hidden"
            aria-hidden="true"
            @pointerdown="pull"
          >
            <span class="h-1.5 w-11 rounded-full bg-line-strong/60" />
          </div>
          <div
            class="dialog-head -mx-[calc(1.25rem-4px)] mb-1 flex items-start gap-3 px-[calc(1.25rem-4px)] pt-5 pb-3 md:-mx-[calc(1.5rem-4px)] md:-mt-6 md:px-[calc(1.5rem-4px)] md:pt-6"
            :class="[dragging && !fullOnMobile ? 'max-md:touch-none max-md:pt-2' : '-mt-5', scrolled && 'is-over']"
            @pointerdown="pull"
          >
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
            :class="stickyFooter && 'sticky -bottom-5 z-10 -mx-5 -mb-5 bg-parchment-card px-5 pb-4 md:-bottom-6 md:-mx-6 md:-mb-6 md:px-6'"
          >
            <slot name="footer" />
          </div>
        </div>
      </div>
    </MotionPresence>
  </Teleport>
</template>

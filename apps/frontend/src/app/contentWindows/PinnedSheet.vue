<script setup lang="ts">
/**
 * One pinned window on phones: a sheet from the bottom over 80 % of the height. "Minimieren" puts
 * it back into the button, as does pulling it down at its head; closing unpins it. Inside, its own content is the chain.
 */
import { ref, watch } from "vue";

import CloseButton from "@/components/base/CloseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import type { IconName } from "@/components/base/iconNames";
import { provideContentChain } from "@/core/content/contentChain";
import type { ContentView } from "@/core/content/contentPeek";
import { type PinnedWindow, usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import { useFlow } from "@/core/motion/effects";
import { useOverlay } from "@/core/ui/overlayStack";
import { useFramedContent } from "@/modules/content-frame/frame";
import ContentLanguageToggle from "@/modules/import-export/components/ContentLanguageToggle.vue";

import ContentWindowHead from "./ContentWindowHead.vue";

const props = defineProps<{
  campaignId: string;
  window: PinnedWindow;
  view: ContentView;
  icon: IconName;
  kind: string;
  name: string;
}>();
const emit = defineEmits<{ missing: [] }>();

const { t } = useAppI18n();
const pins = usePinnedContent();
const sheet = ref<HTMLElement>();
// Like a dialog: Escape and a tap beside it put it back into the button.
useOverlay({
  element: () => sheet.value,
  modal: true,
  onEscape: () => pins.minimize(props.window.key),
  onOutsideClick: () => pins.minimize(props.window.key),
});
provideContentChain(() => props.window.assetId);

const dragging = useFlow(() => "drag");
function pull(event: PointerEvent): void {
  if (!dragging.value || !sheet.value || (event.target as HTMLElement).closest("button, a, input")) return;
  dragging.value.drag(event, { panel: sheet.value, axis: "y", toward: 1, onDismiss: () => pins.minimize(props.window.key) });
}
const { contentId, gone } = useFramedContent(() => props.campaignId, () => props.window.assetId, () => props.view);
watch(
  gone,
  (missing) => {
    if (missing) emit("missing");
  },
  { immediate: true },
);
</script>

<template>
  <section
    ref="sheet"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    :aria-label="name"
    class="parchment on-parchment fixed inset-x-0 bottom-0 z-70 flex h-[80dvh] flex-col rounded-t-card border-t-2 border-gold shadow-drawer"
  >
    <div
      class="flex justify-center pt-2 pb-1"
      :class="dragging && 'touch-none'"
      aria-hidden="true"
      @pointerdown="pull"
    >
      <span class="h-1.5 w-11 rounded-full bg-line-strong" />
    </div>
    <div
      class="border-b border-line px-4 py-2"
      :class="dragging && 'touch-none'"
      @pointerdown="pull"
    >
      <ContentWindowHead
        :icon="icon"
        :kind="kind"
        :name="name"
      >
        <ContentLanguageToggle
          :campaign-id="campaignId"
          :asset-id="window.assetId"
          size="md"
        />
        <IconButton
          icon="ui-minus"
          size="md"
          :label="t('common.pinned.minimizeSheet')"
          @click="pins.minimize(window.key)"
        />
        <CloseButton
          size="md"
          :label="t('common.pinned.close', { name })"
          @click="pins.unpin(window.key)"
        />
      </ContentWindowHead>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <component
        :is="view.body"
        v-if="contentId"
        :campaign-id="campaignId"
        v-bind="{ [view.idProp]: contentId }"
      />
    </div>
  </section>
</template>

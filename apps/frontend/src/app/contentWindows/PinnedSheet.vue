<script setup lang="ts">
/**
 * One pinned window on phones: a sheet from the bottom over 80 % of the height. "Minimieren" puts
 * it back into the button, closing unpins it. Inside, its own content is the chain.
 */
import { ref, watch } from "vue";

import CloseButton from "@/components/base/CloseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import type { IconName } from "@/components/base/iconNames";
import { provideContentChain } from "@/core/content/contentChain";
import { contentGone, type ContentView, useContentOfAsset } from "@/core/content/contentPeek";
import { type PinnedWindow, usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import { useOverlay } from "@/core/ui/overlayStack";
import LanguageVersionSwitch from "@/modules/import-export/components/LanguageVersionSwitch.vue";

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
const found = useContentOfAsset(() => props.campaignId, () => props.window.assetId, () => props.view);
watch(
  () => contentGone(found),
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
      class="mx-auto mt-2 h-1.5 w-11 rounded-full bg-line-strong"
      aria-hidden="true"
    />
    <div class="border-b border-line px-4 py-2">
      <ContentWindowHead
        :icon="icon"
        :kind="kind"
        :name="name"
      >
        <LanguageVersionSwitch
          :campaign-id="campaignId"
          :asset-id="window.assetId"
          size="md"
          :choose="(assetId) => pins.switchTo(window.key, assetId)"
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
        v-if="found.data.value"
        :campaign-id="campaignId"
        v-bind="{ [view.idProp]: found.data.value.id }"
      />
    </div>
  </section>
</template>

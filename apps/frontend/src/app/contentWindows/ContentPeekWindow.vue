<script setup lang="ts">
/**
 * The peeks of a page with a place for them (`useContentPeekPlace`), in one window that fills it: it
 * shows the content opened last, the arrow leads back to the one it was opened from. Other content
 * turns the old over like a page, as in the window beside a list. The page
 * beside it stays usable; head and closing never scroll away.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import ParchmentFrame from "@/components/layout/ParchmentFrame.vue";
import type { ContentView, PeekEntry } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";
import { flowFor } from "@/core/motion/effects";
import { pictureOf } from "@/core/motion/stillPicture";
import { useSearchContentKinds, kindOfHit } from "@/core/search/entries";
import { useOverlay } from "@/core/ui/overlayStack";

import PeekActions from "./PeekActions.vue";
import PeekContent from "./PeekContent.vue";
import { usePeekFrame } from "./peekFrame";

const props = defineProps<{ entry: PeekEntry; view: ContentView; nested: boolean }>();
const emit = defineEmits<{ close: []; back: []; missing: [] }>();

const { t } = useAppI18n();
const kinds = useSearchContentKinds();
const { contentId, title, canPin } = usePeekFrame(() => props.entry, () => props.view, () => emit("missing"));

const frame = ref<{ $el: HTMLElement }>();
const body = ref<HTMLElement>();
let returnFocus: HTMLElement | null = null;
useOverlay({ element: () => frame.value?.$el, modal: false, onEscape: () => (props.nested ? emit("back") : emit("close")) });

const WAIT_FOR_CONTENT_MS = 600;
/** Takes the turned page away, also when it is cut short. */
let endTurn: (() => void) | null = null;

/** Lays a picture of the window over it and turns it once the next content stands below. */
async function turnOver(): Promise<void> {
  endTurn?.();
  const flow = flowFor("drawer");
  const panel = frame.value?.$el;
  if (!flow || !panel?.parentElement) return;
  const page = document.createElement("div");
  Object.assign(page.style, { position: "absolute", inset: "0", zIndex: "31", pointerEvents: "none" });
  page.inert = true;
  page.setAttribute("aria-hidden", "true");
  const copy = pictureOf(panel);
  copy.dataset.motion = "panel";
  page.append(copy);
  panel.after(page);
  const scrolled = copy.querySelector<HTMLElement>("[data-peek-body]");
  if (scrolled) scrolled.scrollTop = body.value?.scrollTop ?? 0;
  const end = () => {
    page.remove();
    if (endTurn === end) endTurn = null;
  };
  endTurn = end;

  await nextTick();
  if (!contentId.value) {
    await new Promise<void>((resolve) => {
      const stop = watch(contentId, (found) => found && done());
      const timer = setTimeout(done, WAIT_FOR_CONTENT_MS);
      function done(): void {
        stop();
        clearTimeout(timer);
        resolve();
      }
    });
  }
  if (endTurn === end) flow.giveWay(page, "content", end);
}
watch(() => props.entry.key, () => void turnOver(), { flush: "pre" });

/** While it slides in, the window is still outside the page: focusing must not scroll it into view. */
const focus = () => frame.value?.$el.focus({ preventScroll: true });
onMounted(() => {
  returnFocus = document.activeElement as HTMLElement | null;
  focus();
});
watch(
  () => props.entry.key,
  async () => {
    returnFocus = frame.value?.$el.contains(document.activeElement) ? returnFocus : (document.activeElement as HTMLElement | null);
    await nextTick();
    if (body.value) body.value.scrollTop = 0;
    focus();
  },
);
onBeforeUnmount(() => {
  endTurn?.();
  if (frame.value?.$el.contains(document.activeElement)) returnFocus?.focus?.({ preventScroll: true });
});
</script>

<template>
  <ParchmentFrame
    ref="frame"
    tag="section"
    role="dialog"
    :aria-label="title"
    tabindex="-1"
    class="pointer-events-auto flex h-full w-full flex-col shadow-drawer"
  >
    <header class="mx-5 flex shrink-0 items-center gap-2 border-b border-gold/60 py-3">
      <IconButton
        v-if="nested"
        icon="ui-chevron-left"
        :label="t('common.actions.back')"
        data-track="peek.back"
        @click="emit('back')"
      />
      <Icon
        v-else
        :name="kindOfHit(kinds, entry)?.icon ?? 'ui-file'"
        :size="28"
        class="shrink-0 text-brand"
      />
      <h2 class="section-title min-w-0 flex-1 text-[1.5rem]! leading-tight!">
        {{ title }}
      </h2>
      <PeekActions
        :entry="entry"
        :can-pin="canPin"
        :title="title"
      />
      <BaseButton
        variant="primary"
        icon="aktion-schliessen"
        class="shrink-0"
        data-track="peek.close"
        @click="emit('close')"
      >
        {{ t("common.actions.close") }}
      </BaseButton>
    </header>
    <div
      ref="body"
      data-peek-body
      class="scroll-thin-light min-h-0 flex-1 overflow-y-auto px-5 py-4"
    >
      <PeekContent
        v-if="contentId"
        :key="entry.key"
        :entry="entry"
        :view="view"
        :content-id="contentId"
      />
      <Skeleton
        v-else
        shape="block"
        height="12rem"
      />
    </div>
  </ParchmentFrame>
</template>

<script setup lang="ts">
/**
 * The only way to insert HTML: server-rendered Markdown (`contentHtml`), sanitized again with
 * DOMPurify. `v-html` is forbidden everywhere else (`vue/no-v-html`). Raw fields such as `content`
 * are shown as text, never through here.
 *
 * Mentions the server marked (`<span class="mention" data-mention-type data-mention-id>`) are
 * resolved like in the editor when the page provides MENTION_RESOLVER: a target the reader sees is
 * a chip with its current name and, on hover or focus, a card with kind, short description and
 * "Öffnen" (MENTION_OPENER); one that is gone or hidden stays plain text with the stored name.
 */
import DOMPurify from "dompurify";
import { computed, inject, onBeforeUnmount, ref, watch, watchEffect } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { MENTION_OPENER, MENTION_RESOLVER, type MentionRef, type MentionTarget } from "@/core/content/mentions";
import { useAppI18n } from "@/core/i18n";

const props = defineProps<{ html?: string | null }>();

const { t } = useAppI18n();
const resolve = inject(MENTION_RESOLVER, null);
const open = inject(MENTION_OPENER, null);
const root = ref<HTMLElement>();

const sanitized = computed(() =>
  props.html ? DOMPurify.sanitize(props.html, { USE_PROFILES: { html: true }, FORBID_TAGS: ["style", "form"] }) : "",
);

/** The mention a marked element stands for; the stored name is kept on the element. */
function refOf(element: HTMLElement): MentionRef | null {
  const { mentionType: type, mentionId: id } = element.dataset;
  if (!type || !id) return null;
  element.dataset.mentionName ??= element.textContent ?? "";
  return { name: element.dataset.mentionName, type, id };
}

function targetOf(mention: MentionRef): MentionTarget | null | undefined {
  try {
    return resolve?.(mention);
  } catch {
    return undefined;
  }
}

// Runs again when the HTML changes and when the resolver learns a target (it reads reactive state).
watchEffect(
  () => {
    void sanitized.value;
    if (!resolve || !root.value) return;
    for (const element of root.value.querySelectorAll<HTMLElement>("span.mention[data-mention-id]")) {
      const mention = refOf(element);
      if (!mention) continue;
      const target = targetOf(mention);
      element.textContent = target?.name ?? mention.name;
      element.classList.toggle("men", !!target);
      if (target) {
        element.dataset.mentionReady = "";
        element.tabIndex = 0;
      } else {
        delete element.dataset.mentionReady;
        element.removeAttribute("tabindex");
      }
    }
  },
  { flush: "post" },
);

// The card of the mention under the pointer or focus, placed below it.
const card = ref<{ mention: MentionRef; target: MentionTarget; left: number; top: number } | null>(null);
let leaving: ReturnType<typeof setTimeout> | null = null;

function show(event: Event): void {
  const element = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-mention-ready]");
  if (!element) return;
  const mention = refOf(element);
  const target = mention ? targetOf(mention) : null;
  if (!mention || !target) return;
  if (leaving) clearTimeout(leaving);
  const box = element.getBoundingClientRect();
  card.value = { mention, target, left: Math.max(8, Math.min(box.left, window.innerWidth - 280)), top: box.bottom + 6 };
}
function hideSoon(): void {
  if (leaving) clearTimeout(leaving);
  leaving = setTimeout(() => (card.value = null), 200);
}
function keep(): void {
  if (leaving) clearTimeout(leaving);
}
function openCard(): void {
  if (card.value && !card.value.target.static) open?.(card.value.mention);
  card.value = null;
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") card.value = null;
  if (event.key === "Enter" && (event.target as HTMLElement).closest("[data-mention-ready]")) {
    show(event);
    openCard();
  }
}

// The card is placed once; scrolling anywhere closes it rather than leaving it behind.
const closeOnScroll = () => (card.value = null);
watch(card, (shown, before) => {
  if (shown && !before) window.addEventListener("scroll", closeOnScroll, { capture: true, passive: true });
  if (!shown && before) window.removeEventListener("scroll", closeOnScroll, { capture: true });
});

onBeforeUnmount(() => {
  if (leaving) clearTimeout(leaving);
  window.removeEventListener("scroll", closeOnScroll, { capture: true });
});
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- sanitized above; the one allowed place -->
  <div
    ref="root"
    class="safe-html"
    @mouseover="show"
    @mouseout="hideSoon"
    @focusin="show"
    @focusout="hideSoon"
    @keydown="onKeydown"
    v-html="sanitized"
  />
  <!-- eslint-enable vue/no-v-html -->
  <Teleport to="body">
    <div
      v-if="card"
      class="men-card !fixed !flex"
      role="tooltip"
      :style="{ left: `${card.left}px`, top: `${card.top}px` }"
      @mouseenter="keep"
      @mouseleave="hideSoon"
    >
      <span class="flex min-w-0 flex-1 flex-col gap-1">
        <span
          v-if="card.target.typeLabel"
          class="meta"
        >{{ card.target.typeLabel }}</span>
        <span class="font-semibold text-heading">{{ card.target.name }}</span>
        <span
          v-if="card.target.summary"
          class="text-ink-2"
        >{{ card.target.summary }}</span>
        <BaseButton
          v-if="!card.target.static && open"
          size="xs"
          class="mt-1 self-start"
          @click="openCard"
        >
          {{ t("common.mention.open") }}
        </BaseButton>
      </span>
    </div>
  </Teleport>
</template>

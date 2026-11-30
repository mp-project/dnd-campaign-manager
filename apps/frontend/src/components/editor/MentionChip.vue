<script setup lang="ts">
/**
 * A mention in the rich text editor: a chip with the current name (MENTION_RESOLVER; the stored
 * name while unknown, struck through when gone or hidden) and a card on hover or focus with the
 * kind and short description, "Öffnen" (MENTION_OPENER), and while editing "Ändern" (the
 * `MentionPicker` below the chip picks a new target) and "Entfernen" (the name stays as text).
 */
import { NodeViewWrapper, nodeViewProps, VueRenderer } from "@tiptap/vue-3";
import { computed, inject, markRaw, onBeforeUnmount, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { MENTION_OPENER, MENTION_RESOLVER, type MentionRef } from "@/core/content/mentions";
import { MENTION_SOURCE, type MentionItem } from "@/core/content/mentionSource";
import { useAppI18n } from "@/core/i18n";

import { floatingLayer, followBelow, mentionAttrs } from "./contentMention";
import MentionPicker from "./MentionPicker.vue";

const props = defineProps(nodeViewProps);
const { t } = useAppI18n();
const resolve = inject(MENTION_RESOLVER, null);
const open = inject(MENTION_OPENER, null);
const source = inject(MENTION_SOURCE, null);

const mention = computed<MentionRef>(() => ({
  name: String(props.node.attrs.label ?? ""),
  type: String(props.node.attrs.type ?? "note"),
  id: String(props.node.attrs.id ?? ""),
}));
const target = computed(() => {
  try {
    return resolve?.(mention.value);
  } catch {
    return undefined;
  }
});
const editable = computed(() => props.editor.isEditable);
const chip = ref<HTMLElement>();

function openTarget(): void {
  if (target.value && !target.value.static) open?.(mention.value);
}

function remove(): void {
  const at = props.getPos();
  if (typeof at !== "number") return;
  props.editor.chain().focus().insertContentAt({ from: at, to: at + props.node.nodeSize }, mention.value.name).run();
}

// "Ändern": the picker below the chip, closed by a pick, Esc or a click elsewhere.
let picker: { renderer: VueRenderer; layer: HTMLElement; stop: () => void } | null = null;
function closePicker(): void {
  picker?.stop();
  picker?.renderer.destroy();
  picker?.layer.remove();
  picker = null;
  document.removeEventListener("keydown", onKey, true);
  document.removeEventListener("mousedown", onOutside, true);
}
function onKey(event: KeyboardEvent): void {
  if (!picker) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closePicker();
    return;
  }
  if (event.target instanceof HTMLInputElement) return;
  const used = (picker.renderer.ref as { onKeyDown?: (e: KeyboardEvent) => boolean } | null)?.onKeyDown?.(event);
  if (used) event.preventDefault();
}
function onOutside(event: MouseEvent): void {
  if (picker && !picker.layer.contains(event.target as Node)) closePicker();
}
function change(): void {
  if (!source || picker) return;
  source.term.value = "";
  source.section.value = "all";
  const layer = floatingLayer(chip.value ?? props.editor.view.dom);
  const renderer = new VueRenderer(MentionPicker, {
    props: {
      // markRaw: VueRenderer makes its props deeply reactive, which would unwrap the source's refs.
      source: markRaw(source),
      id: `mention-change-${mention.value.id}`,
      onPick: (item: MentionItem) => {
        source.remember(item);
        props.updateAttributes(mentionAttrs(item));
        closePicker();
        props.editor.commands.focus();
      },
    },
    editor: props.editor,
  });
  if (renderer.element) layer.append(renderer.element);
  const stop = chip.value ? followBelow(layer, () => chip.value?.getBoundingClientRect() ?? null, chip.value) : () => undefined;
  picker = { renderer, layer, stop };
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("mousedown", onOutside, true);
}

onBeforeUnmount(closePicker);
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="men-wrap"
  >
    <span
      ref="chip"
      class="men"
      :class="target === null && 'men-gone'"
      tabindex="0"
      :aria-label="target === null ? t('common.mention.gone', { name: mention.name }) : undefined"
      @dblclick="openTarget"
    ><Icon
      :name="target?.icon ?? (mention.type === 'user' ? 'ui-user' : 'ui-link')"
      :size="13"
    />{{ target?.name ?? mention.name }}</span><span
      class="men-card"
      role="tooltip"
      contenteditable="false"
    >
      <span class="flex min-w-0 flex-1 flex-col gap-1">
        <span class="meta">{{ target?.typeLabel || (mention.type === "user" ? t("common.mention.member") : "") }}</span>
        <span class="font-semibold text-heading">{{ target?.name ?? mention.name }}</span>
        <span
          v-if="target?.summary"
          class="text-ink-2"
        >{{ target.summary }}</span>
        <span
          class="mt-1 flex flex-wrap gap-1"
          @mousedown.prevent
        >
          <BaseButton
            v-if="target && !target.static && open"
            size="xs"
            @click="openTarget"
          >
            {{ t("common.mention.open") }}
          </BaseButton>
          <BaseButton
            v-if="editable && source"
            size="xs"
            @click="change"
          >
            {{ t("common.mention.change") }}
          </BaseButton>
          <BaseButton
            v-if="editable"
            size="xs"
            variant="ghost"
            @click="remove"
          >
            {{ t("common.mention.remove") }}
          </BaseButton>
        </span>
      </span>
    </span>
  </NodeViewWrapper>
</template>

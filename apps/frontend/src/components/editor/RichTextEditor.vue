<script setup lang="ts">
/**
 * Text written formatted (Tiptap): a toolbar (bold, italic, lists, link, mention) and the text as it
 * will be read. `v-model` is Markdown, the stored form: the editor reads it when the value comes
 * from outside and writes it back on every change, so no HTML from the browser is ever sent; the
 * server renders the stored Markdown safely again. With `mentions` (a `MentionSource`) `@` opens
 * the `MentionPicker` below the line and mentions are chips (`MentionChip`); the page provides
 * MENTION_RESOLVER and MENTION_OPENER for their current names and "Öffnen".
 *
 * Links: the link tool turns the selected words into a link (or inserts text with one), so the long
 * address doesn't stand in the text; on a link it changes or removes the address. Only addresses
 * the server renders as links are accepted (`normalizeLinkAddress`).
 *
 * Tables have no tool of their own, but those of a text (imported rules) stay and can be edited.
 */
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { EditorContent, useEditor } from "@tiptap/vue-3";
import { computed, onBeforeUnmount, provide, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { MENTION_SOURCE, type MentionSource } from "@/core/content/mentionSource";
import { useAppI18n } from "@/core/i18n";
import { editValues } from "@/core/ui/valueEditor";

import { contentMention } from "./contentMention";
import { normalizeLinkAddress } from "./linkAddress";

const model = defineModel<string>({ default: "" });
const props = withDefaults(
  defineProps<{
    id?: string;
    placeholder?: string;
    invalid?: boolean;
    mentions?: MentionSource | null;
    /** Names the field for screen readers when no label points at `id`. */
    ariaLabel?: string;
    /** Takes the focus once the editor exists (a dialog's first field: the dialog focuses before it is there). */
    autofocus?: boolean;
  }>(),
  { id: undefined, placeholder: "", mentions: null, ariaLabel: undefined },
);
const { t } = useAppI18n();

provide(MENTION_SOURCE, props.mentions);

/** The Markdown the editor wrote last, so the value coming back doesn't reset the cursor. */
let written = model.value;

const editor = useEditor({
  content: model.value,
  autofocus: props.autofocus ? "end" : false,
  contentType: "markdown",
  extensions: [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      // Underlined text has no Markdown form; links stay, but don't open while writing.
      underline: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        // The same addresses the server turns into links; a typed mail address stays text.
        isAllowedUri: (url) => normalizeLinkAddress(url) !== null,
      },
      codeBlock: false,
      horizontalRule: false,
    }),
    Placeholder.configure({ placeholder: () => props.placeholder }),
    TableKit.configure({ table: { resizable: false } }),
    Markdown,
    contentMention(() => props.mentions),
  ],
  editorProps: {
    attributes: {
      class: "rich-text",
      role: "textbox",
      "aria-multiline": "true",
      ...(props.id ? { id: props.id } : {}),
      ...(props.ariaLabel ? { "aria-label": props.ariaLabel } : {}),
    },
  },
  onUpdate: ({ editor: current }) => {
    written = current.getMarkdown();
    model.value = written;
  },
});

watch(model, (value) => {
  if (!editor.value || value === written) return;
  written = value;
  editor.value.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
});
watch(
  () => props.invalid,
  (invalid) => editor.value?.view.dom.setAttribute("aria-invalid", invalid ? "true" : "false"),
);

onBeforeUnmount(() => editor.value?.destroy());

defineExpose({ editor });

type Tool = {
  id: string;
  label: string;
  icon?: IconName;
  text?: string;
  textClass?: string;
  run(anchor: HTMLElement | null): void;
  active(): boolean;
};

/**
 * The link tool: on a link it edits its address (empty removes it); with words selected it links
 * them; without a selection it asks for the text as well and inserts it as a link.
 */
function editLink(anchor: HTMLElement | null): void {
  const current = editor.value;
  if (!current) return;
  const onLink = current.isActive("link");
  if (onLink) current.chain().extendMarkRange("link").run();
  const { from, to, empty } = current.state.selection;
  const href = onLink ? String(current.getAttributes("link").href ?? "") : "";
  const needsText = empty && !onLink;
  const checkAddress = (value: string | number | boolean) => {
    const text = String(value).trim();
    if (!text) return onLink ? "" : t("common.richText.linkRequired");
    return normalizeLinkAddress(text) ? "" : t("common.richText.linkInvalid");
  };

  editValues(anchor, {
    title: onLink ? t("common.richText.linkEdit") : t("common.richText.linkAdd"),
    hint: onLink ? t("common.richText.linkRemoveHint") : "",
    fields: [
      ...(needsText ? [{ key: "text", label: t("common.richText.linkText"), type: "text" as const, required: true, full: true }] : []),
      {
        key: "href",
        label: t("common.richText.linkAddress"),
        type: "text" as const,
        value: href,
        placeholder: "https://…",
        full: true,
        validate: checkAddress,
      },
    ],
    onSave: (values) => {
      const address = normalizeLinkAddress(String(values.href ?? ""));
      const chain = current.chain().focus().setTextSelection({ from, to });
      if (!address) {
        chain.unsetLink().run();
        return;
      }
      if (needsText) {
        chain
          .insertContent({ type: "text", text: String(values.text).trim(), marks: [{ type: "link", attrs: { href: address } }] })
          .unsetMark("link")
          .run();
        return;
      }
      chain.setLink({ href: address }).run();
    },
  });
}
const tools = computed<Tool[]>(() => [
  {
    id: "bold",
    label: t("common.richText.bold"),
    text: "B",
    textClass: "font-bold",
    run: () => editor.value?.chain().focus().toggleBold().run(),
    active: () => !!editor.value?.isActive("bold"),
  },
  {
    id: "italic",
    label: t("common.richText.italic"),
    text: "I",
    textClass: "italic",
    run: () => editor.value?.chain().focus().toggleItalic().run(),
    active: () => !!editor.value?.isActive("italic"),
  },
  {
    id: "heading",
    label: t("common.richText.heading"),
    text: "H",
    textClass: "font-bold",
    run: () => editor.value?.chain().focus().toggleHeading({ level: 3 }).run(),
    active: () => !!editor.value?.isActive("heading"),
  },
  {
    id: "bullets",
    label: t("common.richText.bullets"),
    icon: "ui-list",
    run: () => editor.value?.chain().focus().toggleBulletList().run(),
    active: () => !!editor.value?.isActive("bulletList"),
  },
  {
    id: "numbers",
    label: t("common.richText.numbers"),
    icon: "ui-sort-lines",
    run: () => editor.value?.chain().focus().toggleOrderedList().run(),
    active: () => !!editor.value?.isActive("orderedList"),
  },
  {
    id: "link",
    label: t("common.richText.link"),
    icon: "ui-link",
    run: (anchor) => editLink(anchor),
    active: () => !!editor.value?.isActive("link"),
  },
  ...(props.mentions
    ? [
        {
          id: "mention",
          label: t("common.richText.mention"),
          icon: "orig-verknuepfung" as const,
          run: () => editor.value?.chain().focus().insertContent(" @").run(),
          active: () => false,
        },
      ]
    : []),
]);
</script>

<template>
  <div
    data-rich-editor
    class="relative overflow-visible rounded-control border bg-parchment-card"
    :class="invalid ? 'border-danger' : 'border-line focus-within:border-primary'"
  >
    <div
      class="flex flex-wrap items-center gap-0.5 border-b border-line bg-parchment-sunk px-1.5 py-1"
      role="toolbar"
      :aria-label="t('common.richText.toolbar')"
      :aria-controls="id"
    >
      <BaseButton
        v-for="tool in tools"
        :key="tool.id"
        bare
        icon-only
        variant="ghost"
        size="md"
        :label="tool.label"
        :class="tool.active() && '!bg-primary-soft !text-brand'"
        :aria-pressed="tool.id === 'mention' ? undefined : tool.active()"
        @mousedown.prevent
        @click="tool.run($event.currentTarget as HTMLElement | null)"
      >
        <Icon
          v-if="tool.icon"
          :name="tool.icon"
          :size="18"
        />
        <span
          v-else
          class="font-heading"
          :class="tool.textClass"
        >{{ tool.text }}</span>
      </BaseButton>
    </div>
    <EditorContent
      :editor="editor"
      class="px-3 py-2"
    />
  </div>
</template>

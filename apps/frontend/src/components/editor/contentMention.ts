import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
import type { MarkdownToken } from "@tiptap/core";
import Mention from "@tiptap/extension-mention";
import { VueNodeViewRenderer, VueRenderer } from "@tiptap/vue-3";
import { markRaw } from "vue";

import type { MentionItem, MentionSource } from "@/core/content/mentionSource";

import MentionChip from "./MentionChip.vue";
import MentionPicker from "./MentionPicker.vue";

/** The stored form, the same the server renders and `parseMentions` reads. */
const MENTION = /^@\[([^\]\n]+)\]\(([a-z][a-z0-9-]*):([A-Za-z0-9_-]+)\)/;

/** Brackets and line breaks would end the stored mention early, so they leave the name. */
export const mentionLabel = (name: string) => name.replace(/[[\]\n]/g, " ").replace(/\s+/g, " ").trim();

export const mentionAttrs = (item: MentionItem) => ({ id: item.id, label: mentionLabel(item.name), type: item.type });

/**
 * Keeps a floating element below a rectangle (the line being written, a chip). The element lies in
 * the editor (`floatingLayer`) and is placed relative to it, so it scrolls with the text by itself,
 * without lagging behind; it is placed again when the line moves or a size changes (and flips above
 * the line when there is no room below). `within` is an element in the editor. Returns the stop.
 */
export function followBelow(element: HTMLElement, rect: () => DOMRect | null, within: Element): () => void {
  const reference = {
    getBoundingClientRect: () => rect() ?? within.getBoundingClientRect(),
    contextElement: within,
  };
  return autoUpdate(
    reference,
    element,
    () => {
      void computePosition(reference, element, {
        placement: "bottom-start",
        strategy: "absolute",
        middleware: [offset(6), flip(), shift({ padding: 8 })],
      }).then(({ x, y }) => Object.assign(element.style, { left: `${x}px`, top: `${y}px` }));
    },
    // Scrolling moves the layer with the text; only the layout of the editor moves the line.
    { ancestorScroll: false },
  );
}

/**
 * A layer for a picker inside the rich text editor `within` belongs to (`data-rich-editor`, its
 * positioned root), so it scrolls with the text; removed again with `remove()`.
 */
export function floatingLayer(within: Element): HTMLElement {
  const host = within.closest("[data-rich-editor]") ?? document.body;
  const layer = document.createElement("div");
  Object.assign(layer.style, { position: "absolute", left: "0", top: "0", zIndex: "80" });
  host.append(layer);
  return layer;
}

/**
 * Mentions in the rich text editor: `@` opens the `MentionPicker` below the line, a pick inserts a
 * chip (`MentionChip`), Markdown stores it as `@[Name](type:id)`. `source` gives the editor's
 * `MentionSource`; without one `@` stays a plain character.
 */
export function contentMention(source: () => MentionSource | null) {
  return Mention.extend({
    addAttributes() {
      return {
        id: { default: null, parseHTML: (element) => element.getAttribute("data-mention-id") },
        label: { default: null, parseHTML: (element) => element.textContent },
        type: { default: "note", parseHTML: (element) => element.getAttribute("data-mention-type") },
      };
    },
    renderHTML({ node }) {
      return [
        "span",
        { class: "mention", "data-mention-id": node.attrs.id, "data-mention-type": node.attrs.type },
        node.attrs.label ?? "",
      ];
    },
    parseHTML() {
      return [{ tag: "span.mention[data-mention-id]" }];
    },
    renderText({ node }) {
      return `@${node.attrs.label ?? ""}`;
    },
    addNodeView() {
      return VueNodeViewRenderer(MentionChip);
    },
    markdownTokenizer: {
      name: "mention",
      level: "inline",
      start: (src: string) => src.indexOf("@["),
      tokenize(src: string) {
        const match = MENTION.exec(src);
        if (!match) return undefined;
        return { type: "mention", raw: match[0], label: match[1], mentionType: match[2], id: match[3] };
      },
    },
    parseMarkdown(token: MarkdownToken) {
      const { label, mentionType, id } = token as MarkdownToken & { label?: string; mentionType?: string; id?: string };
      return { type: "mention", attrs: { label, type: mentionType, id } };
    },
    renderMarkdown(node: { attrs?: { label?: string; type?: string; id?: string } }) {
      const attrs = node.attrs ?? {};
      return attrs.id ? `@[${mentionLabel(attrs.label ?? "")}](${attrs.type ?? "note"}:${attrs.id})` : "";
    },
  }).configure({
    suggestion: {
      char: "@",
      allowSpaces: false,
      items: () => [],
      allow: () => source() !== null,
      command: ({ editor, range, props }) => {
        const item = props as unknown as MentionItem;
        source()?.remember(item);
        editor
          .chain()
          .focus()
          .insertContentAt(range, [{ type: "mention", attrs: mentionAttrs(item) }, { type: "text", text: " " }])
          .run();
      },
      render: () => {
        let renderer: VueRenderer | null = null;
        let layer: HTMLElement | null = null;
        let stop: (() => void) | null = null;
        // The suggestion's newest rectangle of the line, asked again on every scroll.
        let rect: () => DOMRect | null = () => null;

        return {
          onStart: (props) => {
            const current = source();
            if (!current) return;
            current.term.value = props.query;
            current.section.value = "all";
            layer = floatingLayer(props.editor.view.dom);
            renderer = new VueRenderer(MentionPicker, {
              // markRaw: VueRenderer makes its props deeply reactive, which would unwrap the source's refs.
              props: { source: markRaw(current), onPick: (item: MentionItem) => props.command(item as never) },
              editor: props.editor,
            });
            if (renderer.element) layer.append(renderer.element);
            // The marked `@` and its letters are the anchor; their rectangle while it isn't drawn yet.
            rect = () => props.decorationNode?.getBoundingClientRect() ?? props.clientRect?.() ?? null;
            stop = followBelow(layer, () => rect(), props.decorationNode ?? props.editor.view.dom);
          },
          onUpdate: (props) => {
            const current = source();
            if (current) current.term.value = props.query;
            renderer?.updateProps({ onPick: (item: MentionItem) => props.command(item as never) });
            rect = () => props.decorationNode?.getBoundingClientRect() ?? props.clientRect?.() ?? null;
          },
          onKeyDown: (props) => {
            if (props.event.key === "Escape") {
              stop?.();
              stop = null;
              layer?.remove();
              layer = null;
              return true;
            }
            return (renderer?.ref as { onKeyDown?: (event: KeyboardEvent) => boolean } | null)?.onKeyDown?.(props.event) ?? false;
          },
          onExit: () => {
            stop?.();
            renderer?.destroy();
            layer?.remove();
            stop = null;
            renderer = null;
            layer = null;
          },
        };
      },
    },
  });
}

import { defineComponent, h } from "vue";

import { highlightParts } from "../rulebook";

/**
 * `text` with the parts matching `term` in `<mark>`, rendered without whitespace between the parts
 * (a template would put spaces around them).
 */
export default defineComponent({
  name: "MarkedText",
  props: { text: { type: String, required: true }, term: { type: String, default: "" } },
  setup(props) {
    return () =>
      highlightParts(props.text, props.term).map((part) =>
        part.hit ? h("mark", { class: "rounded-sm bg-warn-soft text-heading" }, part.text) : part.text,
      );
  },
});

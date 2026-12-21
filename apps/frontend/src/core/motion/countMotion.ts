import type { Directive } from "vue";

import { flowFor } from "./effects";

/** `v-count-motion="count"`: the number rolls in when it changes. */
export const vCountMotion: Directive<HTMLElement, number> = {
  updated(element, { value, oldValue }) {
    if (value !== oldValue) flowFor("count")?.count(element);
  },
};

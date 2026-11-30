import { defineStore } from "pinia";
import { ref } from "vue";

/** Whether the general search is open; the button in the top bars and the shortcut share it. */
export const useSearchStore = defineStore("search", () => {
  const open = ref(false);
  return { open };
});

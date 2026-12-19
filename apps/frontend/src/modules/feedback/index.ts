import { defineAsyncComponent } from "vue";

import { defineFrontendModule } from "@/core/modules";

/**
 * Reports to the team from anywhere in the signed-in app: a button in the top bars opens the
 * dialog for bugs, feedback and help, with a picture of the page and the tab's recent log.
 */
export const feedbackModule = defineFrontendModule({
  name: "feedback",
  shell: { header: defineAsyncComponent(() => import("./components/FeedbackButton.vue")) },
});

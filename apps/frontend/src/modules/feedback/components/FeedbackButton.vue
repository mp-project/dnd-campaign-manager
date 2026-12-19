<script setup lang="ts">
/** The button in the top bars that opens the report dialog, loaded with the first click. */
import { defineAsyncComponent, ref } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

const FeedbackDialog = defineAsyncComponent(() => import("./FeedbackDialog.vue"));

const { t } = useAppI18n();
const open = ref(false);
/** Stays mounted once opened, so a text typed survives closing the dialog. */
const used = ref(false);

function show(): void {
  used.value = true;
  open.value = true;
}
</script>

<template>
  <button
    type="button"
    class="flex size-11 items-center justify-center rounded-control text-parchment hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-gold-light"
    :aria-label="t('feedback.button')"
    :title="t('feedback.button')"
    aria-haspopup="dialog"
    data-track="shell.feedback"
    @click="show"
  >
    <Icon
      name="ui-message"
      :size="24"
    />
  </button>
  <FeedbackDialog
    v-if="used"
    v-model="open"
  />
</template>

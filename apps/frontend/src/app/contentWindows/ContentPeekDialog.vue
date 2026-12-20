<script setup lang="ts">
/** One peek as a dialog over what is open, titled by the content's current name. */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import type { ContentView, PeekEntry } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";

import PeekActions from "./PeekActions.vue";
import PeekContent from "./PeekContent.vue";
import { usePeekFrame } from "./peekFrame";

const props = defineProps<{ entry: PeekEntry; view: ContentView }>();
const emit = defineEmits<{ close: []; missing: [] }>();

const { t } = useAppI18n();
const { contentId, title, canPin } = usePeekFrame(() => props.entry, () => props.view, () => emit("missing"));
const open = computed({
  get: () => true,
  set: (value: boolean) => {
    if (!value) emit("close");
  },
});
</script>

<template>
  <ModalDialog
    v-if="contentId"
    v-model="open"
    :title="title"
    :width="view.width ?? '720px'"
  >
    <template #actions>
      <PeekActions
        :entry="entry"
        :can-pin="canPin"
        :title="title"
      />
    </template>
    <PeekContent
      :entry="entry"
      :view="view"
      :content-id="contentId"
    />
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

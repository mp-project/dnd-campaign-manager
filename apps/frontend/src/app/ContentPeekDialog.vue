<script setup lang="ts">
/**
 * One peek: the kind's body (`ContentView.body`, the same building block its list dialog wraps) in
 * a dialog over what is open, titled by the content's current name. Inside, the chain it was
 * opened from holds (`provideContentChain`), so nothing links back to what is already open.
 * Content the viewer can't use (any more) closes the peek with a note.
 */
import { computed, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { provideContentChain } from "@/core/content/contentChain";
import { type ContentView, type PeekEntry, useContentOfAsset } from "@/core/content/contentPeek";
import { useReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";

const props = defineProps<{ entry: PeekEntry; view: ContentView }>();
const emit = defineEmits<{ close: []; missing: [] }>();

const { t } = useAppI18n();
provideContentChain(() => props.entry.chain);
const found = useContentOfAsset(() => props.entry.campaignId, () => props.entry.assetId, () => props.view);
const references = useReferences(() => props.entry.campaignId, () => [props.entry.assetId]);
const title = computed(() => {
  const state = references.get(props.entry.assetId);
  return state?.available ? state.name : "…";
});

watch(
  () => found.data.value === null || found.isError.value,
  (missing) => {
    if (missing) emit("missing");
  },
  { immediate: true },
);
const open = computed({
  get: () => true,
  set: (value: boolean) => {
    if (!value) emit("close");
  },
});
</script>

<template>
  <ModalDialog
    v-if="found.data.value"
    v-model="open"
    :title="title"
    :width="view.width ?? '720px'"
  >
    <component
      :is="view.body"
      :campaign-id="entry.campaignId"
      v-bind="{ [view.idProp]: found.data.value.id }"
    />
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

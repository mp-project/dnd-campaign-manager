<script setup lang="ts">
/** A note to read without leaving the table; its editor opens on the notes' page. */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { noteQuery } from "@/modules/notes/queries";

const props = defineProps<{ campaignId: string; noteId: string }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const { segment } = useCurrentCampaign();
const note = useQuery(computed(() => noteQuery(props.campaignId, props.noteId)));
const editor = computed(() => ({ name: "campaign-notes-edit", params: { campaign: segment.value ?? "", note: toRefSegment(props.noteId) } }));
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="note.data.value?.name ?? t('game-table.chapters.notes')"
    width="640px"
    @update:model-value="emit('close')"
  >
    <SkeletonSwitch :loading="note.isPending.value">
      <template #skeleton>
        <Skeleton
          shape="text"
          :lines="4"
        />
      </template>
      <InfoNote
        v-if="note.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(note.error.value)) }}
      </InfoNote>
      <SafeHtml
        v-else-if="note.data.value?.contentHtml"
        :html="note.data.value.contentHtml"
      />
      <p
        v-else
        class="text-ink-2"
      >
        {{ t("game-table.notes.noText") }}
      </p>
    </SkeletonSwitch>
    <template #footer>
      <BaseButton
        icon="aktion-bearbeiten"
        :to="editor"
      >
        {{ t("common.actions.edit") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        @click="emit('close')"
      >
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

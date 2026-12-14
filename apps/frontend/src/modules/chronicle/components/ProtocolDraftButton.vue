<script setup lang="ts">
/**
 * Offers a protocol drawn up from the session's chronicle when a session is closed: its entries
 * (character values left out) oldest first as a list of Markdown points, content named as mentions.
 * Hidden while the session has no entries.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import { KINDS_SHOWN_BY_DEFAULT } from "../model";
import { chronicleQuery } from "../queries";
import { useChronicleSentences } from "../sentence";

const props = defineProps<{ campaignId: string; sessionId: string }>();
const emit = defineEmits<{ draft: [markdown: string] }>();

const { t } = useAppI18n();
const query = useCampaignInfiniteQuery(
  () => props.campaignId,
  (id) => chronicleQuery(id, { sessionId: props.sessionId, kind: [...KINDS_SHOWN_BY_DEFAULT] }),
);
const entries = computed(() => [...(query.data.value?.pages.flatMap((page) => page.data) ?? [])].reverse());
const sentences = useChronicleSentences(() => props.campaignId, entries);

function draft(): void {
  emit("draft", entries.value.map((entry) => `- ${sentences.markdownOf(entry)}`).join("\n"));
}
</script>

<template>
  <div
    v-if="entries.length"
    class="flex flex-wrap items-center gap-3"
  >
    <BaseButton
      size="sm"
      icon="ui-hourglass"
      @click="draft"
    >
      {{ t("chronicle.protocolDraft.button") }}
    </BaseButton>
    <span class="text-[0.875rem] text-ink-2">{{ t("chronicle.protocolDraft.hint", entries.length, { count: entries.length }) }}</span>
  </div>
</template>

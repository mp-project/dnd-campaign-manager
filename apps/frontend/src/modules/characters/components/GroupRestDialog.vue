<script setup lang="ts">
/**
 * The game master lets the whole group rest: every active character of the campaign gets a short
 * or long rest in one action. Dead characters are left out and named afterwards.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { restGroup } from "../api";

const props = defineProps<{ campaignId: string; names: Record<string, string> }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const open = ref(true);
const busy = ref(false);
const failure = ref<string | null>(null);
const kind = ref<"SHORT" | "LONG">("LONG");

function close(): void {
  open.value = false;
  emit("close");
}

async function confirm(): Promise<void> {
  busy.value = true;
  failure.value = null;
  try {
    const answer = await restGroup(props.campaignId, { kind: kind.value });
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "characters") });
    toast.show(t("characters.state.groupRestDone", answer.characterIds.length, { count: answer.characterIds.length }));
    if (answer.skippedIds.length) {
      toast.show(t("characters.state.groupRestSkipped", { names: answer.skippedIds.map((id) => props.names[id] ?? "?").join(", ") }), {
        tone: "info",
      });
    }
    close();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    :model-value="open"
    :title="t('characters.state.groupRest')"
    :busy="busy"
    width="480px"
    @update:model-value="!$event && close()"
  >
    <div class="flex flex-col gap-4">
      <p>{{ t("characters.state.groupRestIntro") }}</p>
      <SegmentedControl
        v-model="kind"
        :label="t('characters.state.restKind')"
        :options="[
          { value: 'SHORT', label: t('characters.state.shortRest') },
          { value: 'LONG', label: t('characters.state.longRest') },
        ]"
      />
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="close"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        :loading="busy"
        @click="confirm"
      >
        {{ kind === "LONG" ? t("characters.state.takeLongRest") : t("characters.state.takeShortRest") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

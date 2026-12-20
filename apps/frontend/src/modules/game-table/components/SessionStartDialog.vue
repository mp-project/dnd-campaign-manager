<script setup lang="ts">
/**
 * Starts a session: who is there (those who said yes come chosen, else all invited), the scene it
 * begins with, and that the invited are told it runs. Afterwards the game table opens.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import type { SessionListItem } from "@/modules/sessions/api";

import { useGameTableActions } from "../actions";
import { startGameTable } from "../api";
import PeopleChoice from "./PeopleChoice.vue";

type Startable = Pick<
  Extract<SessionListItem, { view: "FULL" }>,
  "id" | "name" | "state" | "version" | "participantIds" | "answers" | "startSectionAssetId" | "references"
>;

const props = defineProps<{ campaignId: string; session: Startable }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const router = useRouter();
const queryClient = useQueryClient();
const { segment } = useCurrentCampaign();
const actions = useGameTableActions(() => props.campaignId);

const saidYes = props.session.answers.filter((answer) => answer.response === "YES").map((answer) => answer.userId);
const present = ref<string[]>(saidYes.length ? saidYes : [...props.session.participantIds]);
const startScene = computed(
  () => props.session.references.find((reference) => reference.assetId === props.session.startSectionAssetId)?.name ?? null,
);

async function start(): Promise<void> {
  const started = await actions.run((id) =>
    startGameTable(id, { sessionId: props.session.id, expectedVersion: props.session.version, presentUserIds: present.value }),
  );
  if (!started) return;
  void queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "sessions") });
  emit("close");
  await router.push({ name: "game-table", params: { campaign: segment.value ?? "" } });
}
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="t('game-table.start.title', { name: session.name })"
    :busy="actions.busy.value"
    @update:model-value="emit('close')"
  >
    <div class="grid gap-4">
      <p>
        {{ startScene ? t("game-table.start.scene", { name: startScene }) : t("game-table.start.noScene") }}
      </p>
      <FormField
        :label="t('game-table.start.present')"
        :hint="t('game-table.start.presentHint')"
      >
        <PeopleChoice
          v-model="present"
          :campaign-id="campaignId"
        />
      </FormField>
      <InfoNote v-if="session.participantIds.length">
        {{ t("game-table.start.told") }}
      </InfoNote>
    </div>
    <template #footer>
      <BaseButton
        :disabled="actions.busy.value"
        @click="emit('close')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="ui-play"
        :loading="actions.busy.value"
        @click="start"
      >
        {{ t("game-table.run.start") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

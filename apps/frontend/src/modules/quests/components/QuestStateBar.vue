<script setup lang="ts">
/**
 * Where the quest stands, for game master and editors: its state with a menu to move it on, and
 * "Erneut anbieten" for a finished repeatable quest below its number of runs. Reaching an outcome
 * books the reputation the reward names; the toast says what happened.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useAppI18n } from "@/core/i18n";

import type { FullQuest } from "../api";
import { useQuestFormat } from "../format";
import { canRunAgain, QUEST_STATE_LOOK, QUEST_STATES } from "../model";
import { useQuestStateChange } from "../stateChange";

const props = defineProps<{ campaignId: string; quest: FullQuest }>();

// i18n-dynamic: quests.states.*
const { t } = useAppI18n();
const questFormat = useQuestFormat();
const stateChange = useQuestStateChange(() => props.campaignId);

const items = computed<DropdownItem[]>(() =>
  QUEST_STATES.filter((state) => state !== props.quest.state).map((state) => ({
    label: t(`quests.states.${state}`),
    icon: QUEST_STATE_LOOK[state].icon,
    action: () => void stateChange.change(props.quest, state),
  })),
);
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 rounded-card border border-line bg-parchment-sunk px-3 py-2">
    <span class="text-[0.875rem] text-ink-2">{{ t("quests.dialog.stateBar") }}</span>
    <DropdownMenu
      :items="items"
      align="left"
      :label="t('quests.actions.changeState')"
    >
      <template #trigger="{ toggle }">
        <BaseButton
          size="sm"
          :icon="QUEST_STATE_LOOK[quest.state].icon"
          :loading="stateChange.busy.value"
          @click="toggle"
        >
          {{ t(`quests.states.${quest.state}`) }}
        </BaseButton>
      </template>
    </DropdownMenu>
    <span
      v-if="quest.repeatable"
      class="meta num"
    >{{ questFormat.run(quest) }}</span>
    <BaseButton
      v-if="canRunAgain(quest)"
      size="sm"
      icon="ui-refresh"
      class="ml-auto"
      :disabled="stateChange.busy.value"
      @click="stateChange.rerun(quest)"
    >
      {{ t("quests.actions.rerun") }}
    </BaseButton>
  </div>
</template>

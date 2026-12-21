<script setup lang="ts">
/**
 * Where the encounter stands, for game master and editors: its state (a completed one by its
 * outcome) with a menu to move it on. A victory or defeat books the reputation the reward names,
 * leaving it takes the booking back; the toast says what happened.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useAppI18n } from "@/core/i18n";

import type { FullEncounter } from "../api";
import { useEncounterFormat } from "../format";
import { stateLookOf, stateTargetsOf } from "../model";
import { useEncounterStateChange } from "../stateChange";

const props = defineProps<{ campaignId: string; encounter: FullEncounter }>();

const { t } = useAppI18n();
const encounterFormat = useEncounterFormat();
const stateChange = useEncounterStateChange(() => props.campaignId);

const items = computed<DropdownItem[]>(() =>
  stateTargetsOf(props.encounter).map((target) => ({
    label: encounterFormat.target(target),
    icon: stateLookOf(target).icon,
    action: () => void stateChange.change(props.encounter, target),
  })),
);
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 rounded-card border border-line bg-parchment-sunk px-3 py-2">
    <span class="text-[0.875rem] text-ink-2">{{ t("encounters.dialog.stateBar") }}</span>
    <DropdownMenu
      :items="items"
      align="left"
      :label="t('encounters.actions.changeState')"
    >
      <template #trigger="{ toggle }">
        <BaseButton
          size="sm"
          :icon="stateLookOf(encounter).icon"
          :loading="stateChange.busy.value"
          @click="toggle"
        >
          {{ encounterFormat.state(encounter) }}
        </BaseButton>
      </template>
    </DropdownMenu>
  </div>
</template>

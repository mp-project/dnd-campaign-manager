<script setup lang="ts">
/**
 * The game master advances the group: with experience points an amount split over the characters
 * chosen (or given to each of them), with milestones the level they may now reach. Active
 * characters only; all are chosen at first. Undone through the characters' history as one action.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";

import { splitExperience, useGroupProgress } from "../progressEditing";

const props = defineProps<{
  campaignId: string;
  mode: "XP" | "MILESTONE";
  characters: { id: string; name: string }[];
  /** Experience to start with, e.g. the reward of an encounter or quest. */
  initialAmount?: number | null;
  /** The characters chosen at first (e.g. those at the table of a session); all when not given. */
  initialChosen?: string[] | null;
}>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const group = useGroupProgress(computed(() => props.campaignId));
const open = ref(true);
const failure = ref<string | null>(null);

const chosen = ref<string[]>(
  props.initialChosen ? props.characters.map((row) => row.id).filter((id) => props.initialChosen?.includes(id)) : props.characters.map((row) => row.id),
);
const amount = ref<string | number>(props.initialAmount ? String(props.initialAmount) : "");
const split = ref<"SPLIT" | "EACH">("SPLIT");
const level = ref(2);

const amountValue = computed(() => {
  const value = Number(String(amount.value).trim() || NaN);
  return Number.isInteger(value) && value !== 0 ? value : null;
});
const shares = computed(() => {
  const value = amountValue.value;
  if (value === null || chosen.value.length === 0) return [];
  const amounts = split.value === "SPLIT" ? splitExperience(value, chosen.value.length) : chosen.value.map(() => value);
  return chosen.value.map((characterId, index) => ({ characterId, amount: amounts[index] ?? 0 })).filter((row) => row.amount !== 0);
});
const shareOf = (id: string) => shares.value.find((row) => row.characterId === id)?.amount ?? null;
const ready = computed(() => chosen.value.length > 0 && (props.mode === "MILESTONE" || shares.value.length > 0));
const levelOptions = computed(() =>
  Array.from({ length: 20 }, (_, index) => ({ value: index + 1, label: t("characters.sheet.levelOf", { level: index + 1 }) })),
);

function toggle(id: string, on: boolean): void {
  chosen.value = on ? [...new Set([...chosen.value, id])] : chosen.value.filter((other) => other !== id);
}

function close(): void {
  open.value = false;
  emit("close");
}

async function confirm(): Promise<void> {
  if (!ready.value) return;
  failure.value = null;
  try {
    if (props.mode === "XP") {
      await group.award(shares.value);
      toast.show(t("characters.groupProgress.awarded", shares.value.length, { count: shares.value.length }));
    } else {
      const all = chosen.value.length === props.characters.length;
      await group.milestone(level.value, all ? undefined : chosen.value);
      toast.show(t("characters.groupProgress.released", { level: level.value }));
    }
    close();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  }
}
</script>

<template>
  <ModalDialog
    :model-value="open"
    :title="mode === 'XP' ? t('characters.groupProgress.awardTitle') : t('characters.groupProgress.milestoneTitle')"
    :busy="group.busy.value"
    width="520px"
    @update:model-value="!$event && close()"
  >
    <div class="flex flex-col gap-4">
      <p class="text-ink-2">
        {{ mode === "XP" ? t("characters.groupProgress.awardIntro") : t("characters.groupProgress.milestoneIntro") }}
      </p>
      <template v-if="mode === 'XP'">
        <FormField
          v-slot="field"
          :label="t('characters.progress.amount')"
          :hint="t('characters.progress.awardHint')"
        >
          <TextInput
            :id="field.id"
            v-model="amount"
            type="number"
            inputmode="numeric"
            class="w-40"
            :aria-describedby="field.describedby"
          />
        </FormField>
        <SegmentedControl
          v-model="split"
          :label="t('characters.groupProgress.how')"
          :options="[
            { value: 'SPLIT', label: t('characters.groupProgress.split') },
            { value: 'EACH', label: t('characters.groupProgress.each') },
          ]"
        />
      </template>
      <FormField
        v-else
        v-slot="field"
        :label="t('characters.groupProgress.level')"
      >
        <SelectInput
          :id="field.id"
          v-model="level"
          :options="levelOptions"
        />
      </FormField>
      <fieldset class="flex flex-col gap-1">
        <legend class="mb-1 font-semibold">
          {{ t("characters.groupProgress.characters") }}
        </legend>
        <p
          v-if="characters.length === 0"
          class="text-ink-2"
        >
          {{ t("characters.groupProgress.none") }}
        </p>
        <div
          v-for="row in characters"
          :key="row.id"
          class="flex items-center justify-between gap-3"
        >
          <CheckBox
            :model-value="chosen.includes(row.id)"
            :label="row.name"
            @update:model-value="toggle(row.id, $event)"
          />
          <span
            v-if="mode === 'XP' && shareOf(row.id) !== null"
            class="text-ink-2"
          >{{ t("characters.groupProgress.share", { amount: format.number(shareOf(row.id) ?? 0) }) }}</span>
        </div>
      </fieldset>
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
        :disabled="group.busy.value"
        @click="close"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="ui-star"
        :loading="group.busy.value"
        :disabled="!ready"
        @click="confirm"
      >
        {{ mode === "XP" ? t("characters.groupProgress.award") : t("characters.groupProgress.release") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

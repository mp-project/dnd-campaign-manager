<script setup lang="ts">
/**
 * A rest of one character. Short: choose how many hit dice to spend per die; the app rolls them,
 * or the player types what their dice showed. Long: says what comes back (by the campaign's
 * edition: 2014 half the hit dice, from 2024 all). Closing without resting changes nothing.
 */
import { computed, reactive, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";

import type { FullCharacter } from "../api";
import { facesOf, type useCharacterState } from "../stateEditing";

const props = defineProps<{ kind: "SHORT" | "LONG"; character: FullCharacter; editing: ReturnType<typeof useCharacterState> }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const toast = useToast();
const open = ref(true);
const busy = ref(false);
const failure = ref<string | null>(null);

const state = computed(() => props.character.state);
const dice = computed(() => state.value.hitDice.map((die) => ({ ...die, left: die.total - die.spent })));
const counts = reactive<Record<string, number>>({});
const selfRolled = ref(false);
/** Typed results per die, as text while typed. */
const rolls = reactive<Record<string, (string | number)[]>>({});

const rollsOf = (die: string) => {
  const count = counts[die] ?? 0;
  const list = rolls[die] ?? (rolls[die] = []);
  while (list.length < count) list.push("");
  return list.slice(0, count);
};
const rollValid = (die: string, value: string | number) => {
  const roll = Number(String(value).trim() || NaN);
  return Number.isInteger(roll) && roll >= 1 && roll <= facesOf(die);
};
const ready = computed(
  () => !selfRolled.value || dice.value.every((die) => rollsOf(die.die).every((value) => rollValid(die.die, value))),
);
const dieName = (die: string) => rules.dice(1, String(facesOf(die)));

function close(): void {
  open.value = false;
  emit("close");
}

async function confirm(): Promise<void> {
  busy.value = true;
  failure.value = null;
  try {
    if (props.kind === "LONG") {
      await props.editing.send({ action: "LONG_REST" });
      toast.show(t("characters.state.longRestDone"));
    } else {
      const hitDice = dice.value
        .filter((die) => (counts[die.die] ?? 0) > 0)
        .map((die) => ({
          die: die.die,
          count: counts[die.die] ?? 0,
          ...(selfRolled.value ? { rolls: rollsOf(die.die).map(Number) } : {}),
        }));
      const answer = await props.editing.send({ action: "SHORT_REST", hitDice });
      const healed = answer?.result?.healed ?? 0;
      const rolled = answer?.result?.rolls.map((roll) => roll.roll).join(", ") ?? "";
      toast.show(
        healed > 0 ? t("characters.state.shortRestHealed", { healed, rolls: rolled }) : t("characters.state.shortRestDone"),
      );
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
    :title="kind === 'LONG' ? t('characters.state.longRest') : t('characters.state.shortRest')"
    :busy="busy"
    width="480px"
    @update:model-value="!$event && close()"
  >
    <div class="flex flex-col gap-4">
      <template v-if="kind === 'LONG'">
        <p>{{ t("characters.state.longRestIntro") }}</p>
        <ul class="list-disc pl-5 text-ink-2">
          <li>{{ t("characters.state.longRestHitPoints") }}</li>
          <li>{{ character.computed.editionYear >= 2024 ? t("characters.state.longRestHitDice2024") : t("characters.state.longRestHitDice2014") }}</li>
          <li>{{ t("characters.state.longRestResources") }}</li>
          <li v-if="state.exhaustion">
            {{ t("characters.state.longRestExhaustion") }}
          </li>
        </ul>
      </template>
      <template v-else>
        <p>{{ t("characters.state.shortRestIntro") }}</p>
        <div
          v-for="die in dice"
          :key="die.die"
          class="flex flex-col gap-2"
        >
          <div class="flex items-center justify-between gap-3">
            <span>
              <span class="font-semibold">{{ dieName(die.die) }}</span>
              <span class="ml-2 text-ink-2">{{ t("characters.state.hitDiceLeft", { left: die.left, total: die.total }) }}</span>
            </span>
            <NumberStepper
              v-model="counts[die.die]"
              :label="t('characters.state.spendDice', { die: dieName(die.die) })"
              :min="0"
              :max="die.left"
            />
          </div>
          <div
            v-if="selfRolled && (counts[die.die] ?? 0) > 0"
            class="flex flex-wrap gap-2"
          >
            <TextInput
              v-for="(_, index) in rollsOf(die.die)"
              :key="index"
              v-model="rolls[die.die]![index]"
              type="number"
              inputmode="numeric"
              class="w-20"
              :invalid="rolls[die.die]![index] !== '' && !rollValid(die.die, rolls[die.die]![index]!)"
              :aria-label="t('characters.state.rollOf', { die: dieName(die.die), number: index + 1 })"
            />
          </div>
        </div>
        <ToggleSwitch
          v-model="selfRolled"
          :label="t('characters.state.selfRolled')"
          :description="t('characters.state.selfRolledHint')"
        />
        <p class="text-ink-2 text-[0.875rem]">
          {{ t("characters.state.shortRestResources") }}
        </p>
      </template>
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
        :disabled="!ready"
        @click="confirm"
      >
        {{ kind === "LONG" ? t("characters.state.takeLongRest") : t("characters.state.takeShortRest") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

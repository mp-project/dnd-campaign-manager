<script setup lang="ts">
/**
 * The live state at the head of the sheet: hit points with damage and healing, temporary hit
 * points, death saves while down, conditions, exhaustion and inspiration. Every
 * change is a command with a delta (`useCharacterState`); damage and healing offer "Rückgängig"
 * in their toast. Who may not change it reads the same values. The slot
 * stands between hit points and conditions (the combat values).
 */
import { computed, ref, watch } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import EditableValue from "@/components/base/EditableValue.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import HpBar from "@/components/data/HpBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useReferences } from "@/core/content/references";
import { CONDITIONS } from "@/core/rules/vocabulary";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";
import { editValues } from "@/core/ui/valueEditor";
import ConditionInfo from "@/modules/ruleset/components/ConditionInfo.vue";

import type { CharacterState, FullCharacter, StateCommand } from "../api";
import { hitPointsBack, type useCharacterState } from "../stateEditing";

type StateAnswer = NonNullable<Awaited<ReturnType<ReturnType<typeof useCharacterState>["send"]>>>;

const props = defineProps<{ character: FullCharacter; editing: ReturnType<typeof useCharacterState> }>();
defineSlots<{ default?(): unknown }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const toast = useToast();
const { campaignId } = useCurrentCampaign();

const state = computed(() => props.character.state);
const canChange = computed(() => props.editing.canChange.value);
const busy = computed(() => props.editing.busy.value);
/** As typed; a number field hands back a number, an emptied one a string. */
const amount = ref<string | number>("");
const amountValue = computed(() => {
  const value = Number(String(amount.value).trim());
  return Number.isInteger(value) && value > 0 && value <= 9999 ? value : null;
});

async function run(command: StateCommand): Promise<CharacterState | null> {
  try {
    return (await props.editing.send(command))?.state ?? null;
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
    return null;
  }
}

const form = ref<HTMLFormElement>();
/** A button was pressed without an amount; stays until one is typed. */
const amountMissing = ref(false);
watch(amountValue, (value) => {
  if (value !== null) amountMissing.value = false;
});
/** The typed amount; without one the field says so and takes the focus. */
function requireAmount(): number | null {
  amountMissing.value = amountValue.value === null;
  if (amountMissing.value) form.value?.querySelector("input")?.focus();
  return amountValue.value;
}

/** Sends what the typed amount does to hit points; the toast says what it did and takes it back. */
async function applyAmount(command: StateCommand, messageOf: (answer: StateAnswer) => string): Promise<void> {
  const before = state.value;
  let answer: StateAnswer | null;
  try {
    answer = await props.editing.send(command);
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
    return;
  }
  if (!answer) return;
  amount.value = "";
  const back = hitPointsBack(before, answer);
  toast.show(messageOf(answer), {
    ...(back
      ? {
          action: {
            label: t("common.actions.undo"),
            run: async () => {
              await run(back);
            },
          },
        }
      : {}),
  });
}

async function hit(action: "DAMAGE" | "HEAL"): Promise<void> {
  const value = requireAmount();
  if (value === null) return;
  await applyAmount({ action, amount: value }, ({ state: after, hitPointChange }) => {
    const { current, max } = after.hitPoints;
    if (action === "HEAL") return t("characters.state.healed", { amount: value, current, max });
    const absorbed = -hitPointChange.temp;
    return absorbed > 0
      ? t("characters.state.damagedTemp", { amount: value, absorbed, current, max })
      : t("characters.state.damaged", { amount: value, current, max });
  });
}

/** Temporary hit points don't add up: the higher value counts. A lower one is set at the number itself. */
async function grantTemp(): Promise<void> {
  const value = requireAmount();
  if (value === null) return;
  const { temp } = state.value.hitPoints;
  if (value <= temp) {
    toast.show(t("characters.state.tempKept", { temp }));
    return;
  }
  await applyAmount({ action: "SET_TEMP_HIT_POINTS", amount: value }, () => t("characters.state.tempAdded", { temp: value }));
}

function editHitPoints(anchor: HTMLElement): void {
  editValues(anchor, {
    title: t("characters.state.hitPoints"),
    fields: [
      { key: "current", label: t("characters.state.current"), type: "number", value: state.value.hitPoints.current, min: 0, max: state.value.hitPoints.max },
      { key: "temp", label: t("characters.state.temp"), type: "number", value: state.value.hitPoints.temp, min: 0, max: 9999 },
    ],
    onSave: async (values) => {
      const current = Number(values.current);
      const temp = Number(values.temp);
      if (current !== state.value.hitPoints.current) await props.editing.send({ action: "SET_HIT_POINTS", current });
      if (temp !== state.value.hitPoints.temp) await props.editing.send({ action: "SET_TEMP_HIT_POINTS", amount: temp });
    },
  });
}

const conditionItems = computed((): DropdownItem[] =>
  CONDITIONS.filter((condition) => !state.value.conditions.includes(condition)).flatMap((condition) =>
    condition === "EXHAUSTION"
      ? []
      : [{
          label: rules.condition(condition),
          action: () => void run({ action: "CONDITION", condition, active: true }),
        }],
  ),
);

const exhaustionLabel = computed(() => t("characters.state.exhaustionLevel", { level: state.value.exhaustion }));
const deathSaves = computed(() => state.value.deathSaves);
/** The spell concentrated on, by its name on the sheet (or the compendium's when it is no longer there). */
const concentrationIds = computed(() => (state.value.concentration ? [state.value.concentration.spellAssetId] : []));
const concentrationRefs = useReferences(() => campaignId.value ?? null, concentrationIds);
const concentrationName = computed(() => {
  const id = state.value.concentration?.spellAssetId;
  if (!id) return null;
  const own = props.character.computed.spells.find((spell) => spell.spellAssetId === id);
  if (own) return own.name;
  const found = concentrationRefs.get(id);
  return found?.available ? found.name : t("common.reference.unknown");
});
const marks = (count: number) => Array.from({ length: 3 }, (_, index) => index < count);
</script>

<template>
  <section
    class="card @container flex flex-col gap-4 p-4"
    :aria-label="t('characters.state.title')"
  >
    <div class="flex flex-col gap-4 @2xl:flex-row @2xl:items-start">
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <div class="flex items-baseline justify-between gap-3">
          <h2 class="font-semibold">
            {{ t("characters.state.hitPoints") }}
          </h2>
          <EditableValue
            v-if="canChange"
            :label="t('characters.state.editHitPoints')"
            @edit="editHitPoints"
          >
            <span class="text-[1.5rem] font-semibold tabular-nums">{{ state.hitPoints.current }}</span>
            <span class="text-ink-2"> / {{ state.hitPoints.max }}</span>
          </EditableValue>
          <span
            v-else
            class="tabular-nums"
          >
            <span class="text-[1.5rem] font-semibold">{{ state.hitPoints.current }}</span>
            <span class="text-ink-2"> / {{ state.hitPoints.max }}</span>
          </span>
        </div>
        <HpBar
          :hp="state.hitPoints.current"
          :max="state.hitPoints.max"
          :temp="state.hitPoints.temp"
          :height="12"
        />
        <p class="flex items-center justify-between gap-3 text-[0.9375rem]">
          <span class="flex items-center gap-1.5 text-ink-2"><Icon
            name="ui-shield"
            :size="16"
            class="text-info"
          />{{ t("characters.state.temp") }}</span>
          <b
            class="num"
            :class="state.hitPoints.temp ? 'text-info' : 'text-ink-2'"
          >{{ state.hitPoints.temp }}</b>
        </p>
        <form
          v-if="canChange && !deathSaves.dead"
          ref="form"
          class="mt-1 grid grid-cols-2 items-center gap-2 @lg:flex [&_.btn]:min-h-[2.875rem]"
          novalidate
          @submit.prevent="hit('DAMAGE')"
        >
          <TextInput
            v-model="amount"
            type="number"
            inputmode="numeric"
            class="min-w-16 flex-1 @lg:max-w-40"
            :aria-label="t('characters.state.amount')"
            :placeholder="t('characters.state.amount')"
            :invalid="amountMissing"
            :aria-describedby="amountMissing ? 'hit-amount-missing' : undefined"
          />
          <BaseButton
            type="submit"
            size="sm"
            variant="danger"
            icon="ui-minus"
            :disabled="busy"
          >
            {{ t("characters.state.damage") }}
          </BaseButton>
          <BaseButton
            size="sm"
            icon="ui-plus"
            :disabled="busy"
            @click="hit('HEAL')"
          >
            {{ t("characters.state.heal") }}
          </BaseButton>
          <BaseButton
            size="sm"
            icon="ui-shield"
            :disabled="busy"
            @click="grantTemp"
          >
            {{ t("characters.state.addTemp") }}
          </BaseButton>
        </form>
        <p
          v-if="amountMissing"
          id="hit-amount-missing"
          class="text-[0.875rem] text-danger"
          role="alert"
        >
          {{ t("characters.state.amountMissing") }}
        </p>
      </div>

      <div
        v-if="deathSaves.dying || deathSaves.stable || deathSaves.dead"
        class="flex flex-col gap-2 rounded-card border border-line p-3 @2xl:w-72"
      >
        <p class="font-semibold">
          {{ deathSaves.dead ? t("characters.state.dead") : deathSaves.stable ? t("characters.state.stable") : t("characters.state.deathSaves") }}
        </p>
        <template v-if="!deathSaves.dead && !deathSaves.stable">
          <p class="flex items-center gap-2 text-[0.875rem]">
            <span class="w-24">{{ t("characters.state.successes") }}</span>
            <span
              v-for="(on, index) in marks(deathSaves.successes)"
              :key="`s${index}`"
              class="size-3 rounded-full border border-ok"
              :class="on ? 'bg-ok' : ''"
              aria-hidden="true"
            />
            <span class="sr-only">{{ deathSaves.successes }}</span>
          </p>
          <p class="flex items-center gap-2 text-[0.875rem]">
            <span class="w-24">{{ t("characters.state.failures") }}</span>
            <span
              v-for="(on, index) in marks(deathSaves.failures)"
              :key="`f${index}`"
              class="size-3 rounded-full border border-danger"
              :class="on ? 'bg-danger' : ''"
              aria-hidden="true"
            />
            <span class="sr-only">{{ deathSaves.failures }}</span>
          </p>
          <div
            v-if="canChange"
            class="flex flex-wrap gap-1"
          >
            <BaseButton
              size="sm"
              :disabled="busy"
              @click="run({ action: 'DEATH_SAVE', result: 'SUCCESS' })"
            >
              {{ t("characters.state.saveSuccess") }}
            </BaseButton>
            <BaseButton
              size="sm"
              :disabled="busy"
              @click="run({ action: 'DEATH_SAVE', result: 'FAILURE' })"
            >
              {{ t("characters.state.saveFailure") }}
            </BaseButton>
            <BaseButton
              size="sm"
              :disabled="busy"
              @click="run({ action: 'DEATH_SAVE', result: 'CRITICAL_SUCCESS' })"
            >
              {{ t("characters.state.saveNatural20") }}
            </BaseButton>
            <BaseButton
              size="sm"
              :disabled="busy"
              @click="run({ action: 'DEATH_SAVE', result: 'CRITICAL_FAILURE' })"
            >
              {{ t("characters.state.saveNatural1") }}
            </BaseButton>
            <BaseButton
              size="sm"
              :disabled="busy"
              @click="run({ action: 'STABILIZE' })"
            >
              {{ t("characters.state.stabilize") }}
            </BaseButton>
          </div>
        </template>
      </div>
    </div>

    <slot />

    <div class="flex flex-wrap items-center gap-2">
      <Badge
        v-for="condition in state.conditions"
        :key="condition"
        tone="warn"
      >
        <ConditionInfo :condition="condition" />
        <IconButton
          v-if="canChange"
          icon="aktion-schliessen"
          size="sm"
          class="-my-1 -mr-1"
          :label="t('characters.state.removeCondition', { condition: rules.condition(condition) })"
          :disabled="busy"
          @click="run({ action: 'CONDITION', condition: condition as never, active: false })"
        />
      </Badge>
      <DropdownMenu
        v-if="canChange && conditionItems.length"
        :items="conditionItems"
        align="left"
        :label="t('characters.state.addCondition')"
      >
        <template #trigger="{ toggle }">
          <BaseButton
            size="sm"
            icon="ui-plus"
            :disabled="busy"
            @click="toggle"
          >
            {{ t("characters.state.addCondition") }}
          </BaseButton>
        </template>
      </DropdownMenu>
      <span
        v-if="!state.conditions.length && !canChange"
        class="text-ink-2"
      >{{ t("characters.state.noConditions") }}</span>

      <Badge
        v-if="concentrationName"
        tone="info"
      >
        {{ t("characters.spells.concentratingOn", { name: concentrationName }) }}
        <IconButton
          v-if="canChange"
          icon="aktion-schliessen"
          size="sm"
          class="-my-1 -mr-1"
          :label="t('characters.spells.endConcentration')"
          :disabled="busy"
          @click="run({ action: 'END_CONCENTRATION' })"
        />
      </Badge>
      <span class="flex flex-wrap items-center gap-2">
        <span class="flex items-center gap-1">
          <IconButton
            v-if="canChange"
            icon="ui-minus"
            size="sm"
            :label="t('characters.state.lessExhaustion')"
            :disabled="busy || state.exhaustion === 0"
            @click="run({ action: 'EXHAUSTION', level: state.exhaustion - 1 })"
          />
          <Badge :tone="state.exhaustion ? 'danger' : 'neutral'">
            <ConditionInfo condition="EXHAUSTION">{{ exhaustionLabel }}</ConditionInfo>
          </Badge>
          <IconButton
            v-if="canChange"
            icon="ui-plus"
            size="sm"
            :label="t('characters.state.moreExhaustion')"
            :disabled="busy || state.exhaustion === 6"
            @click="run({ action: 'EXHAUSTION', level: state.exhaustion + 1 })"
          />
        </span>
        <BaseButton
          v-if="state.inspiration ? canChange : editing.canGrantInspiration.value"
          size="sm"
          :icon="state.inspiration ? 'ui-star' : 'ui-plus'"
          :disabled="busy"
          @click="run({ action: 'INSPIRATION', active: !state.inspiration })"
        >
          {{ state.inspiration ? t("characters.state.useInspiration") : t("characters.state.giveInspiration") }}
        </BaseButton>
        <Badge
          v-else-if="state.inspiration"
          tone="gold"
        >{{ t("characters.state.inspiration") }}</Badge>
      </span>
    </div>
  </section>
</template>

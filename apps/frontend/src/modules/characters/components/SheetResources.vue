<script setup lang="ts">
/**
 * What the character uses up and gets back with rests: hit dice, the resources its features
 * declare (Rage, Second Wind …) and spell slots (pact magic apart). Each use is a cut stone
 * (`UseCrystal`): a lit one is left, a dark one used; a tap uses one or gives one back. Shown only where there is any.
 */
import { computed } from "vue";

import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";

import type { FullCharacter, StateCommand } from "../api";
import { facesOf, type useCharacterState } from "../stateEditing";
import SheetHeading from "./SheetHeading.vue";
import UseCrystal from "./UseCrystal.vue";

const props = defineProps<{ character: FullCharacter; editing: ReturnType<typeof useCharacterState> }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const toast = useToast();
const state = computed(() => props.character.state);
const canChange = computed(() => props.editing.canChange.value);

type Row = { id: string; label: string; hint: string | null; max: number; spent: number; command: (amount: number) => StateCommand };

const RECOVERY: Record<string, MessageKey> = {
  SHORT_REST: "characters.state.recovery.SHORT_REST",
  LONG_REST: "characters.state.recovery.LONG_REST",
  DAWN: "characters.state.recovery.DAWN",
  MANUAL: "characters.state.recovery.MANUAL",
  NONE: "characters.state.recovery.NONE",
};

const groups = computed(() => {
  const hitDice: Row[] = state.value.hitDice.map((die) => ({
    id: `die:${die.die}`,
    label: rules.dice(die.total, String(facesOf(die.die))),
    hint: null,
    max: die.total,
    spent: die.spent,
    command: (amount) => ({ action: "USE_HIT_DIE", die: die.die, amount }),
  }));
  const resources: Row[] = state.value.resources.map((resource) => ({
    id: resource.id,
    label: resource.name,
    hint: RECOVERY[resource.recovery] ? t(RECOVERY[resource.recovery]!) : null,
    max: resource.max,
    spent: resource.spent,
    command: (amount) => ({ action: "USE_RESOURCE", resourceId: resource.id, amount }),
  }));
  const slots: Row[] = [
    ...state.value.spellSlots.map((slot) => ({
      id: `slot:${slot.level}`,
      label: t("characters.state.slotLevel", { level: slot.level }),
      hint: null,
      max: slot.max,
      spent: slot.spent,
      command: (amount: number): StateCommand => ({ action: "USE_SPELL_SLOT", slot: String(slot.level) as never, amount }),
    })),
    ...(state.value.pactSlots
      ? [
          {
            id: "slot:PACT",
            label: t("characters.state.pactSlots", { level: state.value.pactSlots.level }),
            hint: t("characters.state.recovery.SHORT_REST"),
            max: state.value.pactSlots.max,
            spent: state.value.pactSlots.spent,
            command: (amount: number): StateCommand => ({ action: "USE_SPELL_SLOT", slot: "PACT", amount }),
          },
        ]
      : []),
  ];
  return [
    { key: "hitDice", icon: "orig-wuerfel" as const, tone: "brand" as const, title: t("characters.state.hitDice"), rows: hitDice },
    { key: "resources", icon: "ui-sparkle" as const, tone: "gold" as const, title: t("characters.state.resources"), rows: resources },
    { key: "slots", icon: "nav-zauber" as const, tone: "violet" as const, title: t("characters.state.spellSlots"), rows: slots },
  ].filter((group) => group.rows.length > 0);
});

/** A tap on a box left uses one; on a used one gives one back. */
async function tap(row: Row, index: number): Promise<void> {
  if (!canChange.value || props.editing.busy.value) return;
  const left = row.max - row.spent;
  try {
    await props.editing.send(row.command(index < left ? 1 : -1));
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
  }
}
</script>

<template>
  <section
    v-if="groups.length"
    class="card flex flex-col gap-4 p-4 shadow-soft"
  >
    <div
      v-for="group in groups"
      :key="group.key"
    >
      <SheetHeading
        :icon="group.icon"
        :title="group.title"
      />
      <ul class="divide-y divide-line">
        <li
          v-for="row in group.rows"
          :key="row.id"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5"
        >
          <span class="min-w-0">
            {{ row.label }}
            <span
              v-if="row.hint"
              class="block text-[0.8125rem] text-ink-2"
            >{{ row.hint }}</span>
          </span>
          <span class="flex flex-wrap items-center gap-1.5">
            <UseCrystal
              v-for="index in row.max"
              :key="index"
              :lit="index - 1 < row.max - row.spent"
              :index="index - 1"
              :tone="group.tone"
              :disabled="!canChange || editing.busy.value"
              :label="
                index - 1 < row.max - row.spent
                  ? t('characters.state.useOne', { name: row.label })
                  : t('characters.state.giveBack', { name: row.label })
              "
              @use="tap(row, index - 1)"
            />
            <span class="ml-1 text-[0.875rem] text-ink-2 tabular-nums">{{ t("characters.state.left", { left: row.max - row.spent, max: row.max }) }}</span>
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>

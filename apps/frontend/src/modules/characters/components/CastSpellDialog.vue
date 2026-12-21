<script setup lang="ts">
/**
 * Casting one spell: choose the slot (a spell or pact slot of at least the spell's level that is
 * left, or as a ritual without one), see what it does at that level for this caster (damage,
 * healing; resolved by the server, nothing rolled), then cast: the slot is spent and a
 * concentration spell replaces the one concentrated on.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { cachePolicy } from "@/core/api/cachePolicy";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";

import { type CharacterCasting, type FullCharacter, resolveSpell } from "../api";
import type { SheetSpell } from "../spellBook";
import type { useCharacterState } from "../stateEditing";

const props = defineProps<{
  campaignId: string;
  character: FullCharacter;
  spell: SheetSpell;
  casting: CharacterCasting | null;
  editing: ReturnType<typeof useCharacterState>;
}>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const toast = useToast();
const open = ref(true);
const busy = ref(false);
const failure = ref<string | null>(null);
const state = computed(() => props.character.state);

type Option = { value: string; label: string; description?: string; slotLevel: number | null };
const options = computed((): Option[] => {
  const { spell } = props;
  if (spell.level === 0) return [];
  const list: Option[] = state.value.spellSlots
    .filter((slot) => slot.level >= spell.level)
    .map((slot) => ({
      value: String(slot.level),
      label: t("characters.state.slotLevel", { level: slot.level }),
      description: t("characters.state.left", { left: slot.max - slot.spent, max: slot.max }),
      slotLevel: slot.level,
      left: slot.max - slot.spent,
    }))
    .filter((slot) => slot.left > 0);
  const pact = state.value.pactSlots;
  if (pact && pact.level >= spell.level && pact.max - pact.spent > 0) {
    list.push({
      value: "PACT",
      label: t("characters.state.pactSlots", { level: pact.level }),
      description: t("characters.state.left", { left: pact.max - pact.spent, max: pact.max }),
      slotLevel: pact.level,
    });
  }
  if (spell.ritual) list.push({ value: "RITUAL", label: t("characters.spells.asRitual"), description: t("characters.spells.asRitualHint"), slotLevel: null });
  return list;
});
/** A spellbook spell not prepared is cast only as a ritual. */
const onlyRitual = computed(() => props.spell.origin === "SPELLBOOK" && !props.spell.prepared);
const shown = computed(() => (onlyRitual.value ? options.value.filter((option) => option.value === "RITUAL") : options.value));
const choice = ref<string>(shown.value[0]?.value ?? "");
const chosen = computed(() => shown.value.find((option) => option.value === choice.value) ?? null);

const modifier = computed(() => {
  const ability = props.casting?.spellcastingAbility;
  return ability ? (props.character.computed.sheet.abilities.find((row) => row.ability === ability)?.modifier ?? null) : null;
});
const characterLevel = computed(() => Math.max(1, props.character.classes.reduce((sum, row) => sum + row.level, 0)));
const slotLevel = computed(() => chosen.value?.slotLevel ?? (props.spell.level > 0 ? props.spell.level : null));
const resolved = useQuery(
  computed(() => ({
    queryKey: campaignKey(props.campaignId, "spells", "resolve", props.spell.spellId, characterLevel.value, slotLevel.value, modifier.value),
    queryFn: () =>
      resolveSpell(props.campaignId, props.spell.spellId, {
        characterLevel: characterLevel.value,
        slotLevel: slotLevel.value,
        caster: {
          ...(modifier.value !== null ? { modifier: modifier.value } : {}),
          ...(props.casting?.attackBonus != null ? { attackBonus: props.casting.attackBonus } : {}),
          ...(props.casting?.saveDc != null ? { saveDc: props.casting.saveDc } : {}),
          proficiencyBonus: props.character.computed.sheet.proficiencyBonus.value,
        },
      }),
    ...cachePolicy("private"),
  })),
);

/** What the spell does at this level, as short lines ("3W6 + 4 Feuer"). */
const workings = computed(() =>
  (resolved.data.value?.effects ?? []).flatMap((effect) => {
    const payload = effect.payload;
    if (payload.type !== "DAMAGE" && payload.type !== "HEAL") return [];
    const dice = payload.dice?.count ? rules.dice(payload.dice.count, payload.dice.faces) : "";
    const amount = payload.amount ? String(payload.amount) : "";
    const value = [dice, amount].filter(Boolean).join(" + ");
    if (!value) return [];
    return [
      payload.type === "DAMAGE"
        ? t("characters.spells.damageLine", { value, type: rules.damageType(payload.damageType) })
        : t("characters.spells.healLine", { value }),
    ];
  }),
);
const replacesConcentration = computed(
  () => props.spell.concentration && !!state.value.concentration && state.value.concentration.spellAssetId !== props.spell.spellAssetId,
);
const ready = computed(() => props.spell.level === 0 || !!chosen.value);

const signed = (value: number | null) => (value === null ? "–" : `${value >= 0 ? "+" : ""}${value}`);

function close(): void {
  open.value = false;
  emit("close");
}

async function cast(): Promise<void> {
  busy.value = true;
  failure.value = null;
  try {
    const slot = props.spell.level === 0 || choice.value === "RITUAL" ? null : (choice.value as "1");
    await props.editing.send({ action: "CAST_SPELL", spellAssetId: props.spell.spellAssetId, slot });
    toast.show(t("characters.spells.cast", { name: props.spell.name }));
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
    :title="t('characters.spells.castTitle', { name: spell.name })"
    :busy="busy"
    width="520px"
    @update:model-value="!$event && close()"
  >
    <div class="flex flex-col gap-4">
      <fieldset
        v-if="spell.level > 0"
        class="flex flex-col gap-2"
      >
        <legend class="mb-1 font-semibold">
          {{ t("characters.spells.chooseSlot") }}
        </legend>
        <RadioCard
          v-for="option in shown"
          :key="option.value"
          v-model="choice"
          name="cast-slot"
          :value="option.value"
          :label="option.label"
          :description="option.description"
        />
        <p
          v-if="!shown.length"
          class="text-ink-2"
        >
          {{ t("characters.spells.noSlotLeft") }}
        </p>
      </fieldset>

      <div
        v-if="workings.length"
        class="card-sunk p-3"
      >
        <p class="font-semibold">
          {{ t("characters.spells.effect") }}
        </p>
        <p
          v-for="line in workings"
          :key="line"
        >
          {{ line }}
        </p>
        <p
          v-if="casting?.saveDc != null || casting?.attackBonus != null"
          class="text-ink-2 text-[0.875rem]"
        >
          {{ t("characters.spells.casterLine", { dc: casting?.saveDc ?? "–", attack: signed(casting?.attackBonus ?? null) }) }}
        </p>
      </div>

      <InfoNote v-if="spell.concentration">
        {{ replacesConcentration ? t("characters.spells.replacesConcentration") : t("characters.spells.startsConcentration") }}
      </InfoNote>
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
        icon="ui-sparkle"
        :loading="busy"
        :disabled="!ready"
        @click="cast"
      >
        {{ t("characters.spells.castAction") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

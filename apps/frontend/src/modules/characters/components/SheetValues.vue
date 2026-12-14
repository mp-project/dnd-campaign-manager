<script setup lang="ts">
/**
 * The sheet's values: ability scores, the combat values, saving throws and skills. Everything is
 * computed by the server; with `editable` a value opens the value editor to set an own value
 * (an override, marked) or go back to the computed one, and an ability score changes its base.
 */
import { computed, toRef } from "vue";

import EditableValue from "@/components/base/EditableValue.vue";
import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { type Ability } from "@/core/rules/vocabulary";
import { editValues } from "@/core/ui/valueEditor";
import { feetOfMetres, metresOfFeet, useDistance } from "@/modules/campaign-settings/distance";

import type { FullCharacter, SheetAttack, SheetValue } from "../api";
import { signed } from "../build";
import { plainValues, useCharacterPatch } from "../sheetEditing";

const props = defineProps<{ character: FullCharacter; editable: boolean }>();
const { t } = useAppI18n();
const rules = useRuleLabels();
const distance = useDistance();
const { number } = useFormat();
const { campaignId } = useCurrentCampaign();
const editing = useCharacterPatch(campaignId, toRef(props, "character") as never);

const sheet = computed(() => props.character.computed.sheet);
const attacks = computed(() => props.character.computed.attacks);

/** Damage as the rules write it: dice plus bonus and the damage type ("1W8 + 3 Hieb"); versatile two-handed behind it. */
function damageText(attack: SheetAttack): string {
  const { dice, fixed, bonus, damageType } = attack.damage;
  const base = dice ? rules.dice(dice.count, dice.faces) : fixed !== null ? String(fixed) : null;
  if (!base) return "–";
  const withBonus = bonus ? `${base} ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)}` : base;
  const typed = damageType ? `${withBonus} ${rules.damageType(damageType)}` : withBonus;
  if (!attack.versatileDiceFaces || !dice) return typed;
  return t("characters.attacks.versatile", { damage: typed, dice: rules.dice(dice.count, attack.versatileDiceFaces) });
}

// i18n-dynamic: characters.sheet.values.*
const labelOf = (key: string) => t(`characters.sheet.values.${key}` as never);
const shown = (key: string, value: number) => (key === "speed" ? distance.format(value) : key === "initiative" ? signed(value) : key === "proficiencyBonus" ? signed(value) : String(value));

/** The value editor for a computed value: an own number, or back to the computed one. */
function editOverride(
  anchor: HTMLElement,
  title: string,
  value: SheetValue,
  save: (value: number | null) => Promise<void>,
  range: Range,
) {
  const { convert, ...limits } = range;
  const toShown = convert?.toShown ?? ((stored: number) => stored);
  const toStored = convert?.toStored ?? ((typed: number) => typed);
  const computedText = number(toShown(value.computed));
  editValues(anchor, {
    title,
    hint: t("characters.sheet.computedHint", { value: computedText }),
    fields: [
      { key: "value", label: t("characters.sheet.ownValue"), type: "number", value: toShown(value.value), ...limits },
      { key: "computed", label: t("characters.sheet.useComputed", { value: computedText }), type: "toggle", value: !value.overridden },
    ],
    // A typed number is an own value; the switch brings back the computed one.
    onSave: (values) => {
      const typed = toStored(Number(values.value));
      const computed = values.computed === true && (value.overridden || typed === value.value);
      return save(computed ? null : typed);
    },
  });
}

type Range = { min: number; max: number; step?: number; unit?: string; convert?: { toShown(stored: number): number; toStored(typed: number): number } };

const RANGES = computed((): Record<string, Range> => ({
  armorClass: { min: 0, max: 50 },
  maxHitPoints: { min: 1, max: 9999 },
  initiative: { min: -20, max: 30 },
  // Speeds are stored in feet and typed in the campaign's unit.
  speed: distance.metres.value
    ? { min: 0, max: metresOfFeet(500), step: 1.5, unit: distance.suffix.value, convert: { toShown: metresOfFeet, toStored: feetOfMetres } }
    : { min: 0, max: 500, unit: distance.suffix.value },
  proficiencyBonus: { min: 0, max: 20 },
  passivePerception: { min: 0, max: 50 },
}));

function editAbility(anchor: HTMLElement, ability: Ability): void {
  editValues(anchor, {
    title: rules.ability(ability),
    hint: t("characters.sheet.abilityHint"),
    fields: [{ key: "value", label: t("characters.sheet.baseScore"), type: "number", value: props.character.abilities[ability], min: 1, max: 30 }],
    onSave: (values) => editing.patch({ abilities: { ...props.character.abilities, [ability]: Number(values.value) } }),
  });
}

const PROFICIENCY_MARK: Record<string, string> = { NONE: "○", PROFICIENT: "●", EXPERTISE: "◆" };
</script>

<template>
  <div class="@container flex flex-col gap-6">
    <section :aria-label="t('characters.sheet.abilities')">
      <!-- Two columns where three would squeeze the long names ("Geschicklichkeit"). -->
      <ul class="grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-6">
        <li
          v-for="row in sheet.abilities"
          :key="row.ability"
          class="card-sunk flex flex-col items-center gap-1 p-3 text-center"
        >
          <span class="text-[0.8125rem] tracking-wide text-ink-2 uppercase">{{ rules.ability(row.ability) }}</span>
          <EditableValue
            :editable="editable"
            :label="t('characters.sheet.editAbility', { ability: rules.ability(row.ability) })"
            @edit="editAbility($event, row.ability)"
          >
            <span class="font-display text-[1.75rem] leading-none">{{ signed(row.modifier) }}</span>
          </EditableValue>
          <span class="text-[0.9375rem]">{{ row.score }}</span>
          <span
            v-if="row.increase"
            class="meta"
          >{{ t("characters.sheet.baseAndIncrease", { base: row.base, increase: signed(row.increase) }) }}</span>
        </li>
      </ul>
    </section>

    <section :aria-label="t('characters.sheet.combat')">
      <ul class="grid grid-cols-2 gap-3 @xl:grid-cols-3 @3xl:grid-cols-6">
        <li
          v-for="entry in plainValues(sheet)"
          :key="entry.key"
          class="card-sunk flex flex-col items-center gap-1 p-3 text-center"
        >
          <span class="text-[0.8125rem] text-ink-2">{{ labelOf(entry.key) }}</span>
          <EditableValue
            v-if="entry.value"
            :editable="editable"
            :label="t('characters.sheet.editValue', { value: labelOf(entry.key) })"
            @edit="editOverride($event, labelOf(entry.key), entry.value!, (value) => editing.override(entry.key, value), RANGES[entry.key]!)"
          >
            <span class="font-display text-[1.5rem] leading-none">{{ shown(entry.key, entry.value.value) }}</span>
          </EditableValue>
          <span
            v-else
            class="text-ink-3"
          >–</span>
          <span
            v-if="entry.value?.overridden"
            class="meta inline-flex items-center gap-1"
          >
            <Icon
              name="aktion-bearbeiten"
              :size="16"
            />
            {{ t("characters.sheet.overridden", { value: shown(entry.key, entry.value.computed) }) }}
          </span>
        </li>
      </ul>
      <p
        v-if="sheet.hitPoints.hitDice.length"
        class="meta mt-2"
      >
        {{ t("characters.sheet.hitDice") }}: {{ sheet.hitPoints.hitDice.map((die) => rules.dice(die.count, die.die.replace(/^d/i, ""))).join(" + ") }}
      </p>
    </section>

    <section v-if="attacks.length">
      <h3 class="mb-2 font-semibold">
        {{ t("characters.attacks.title") }}
      </h3>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="attack in attacks"
          :key="attack.instanceId"
          class="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2"
        >
          <span class="min-w-40 flex-1 font-semibold">{{ attack.name ?? t("characters.inventory.unknownItem") }}</span>
          <span class="tabular-nums">
            {{ attack.attackBonus === null ? "–" : t("characters.attacks.toHit", { bonus: signed(attack.attackBonus) }) }}
          </span>
          <span class="tabular-nums">{{ damageText(attack) }}</span>
          <span
            v-if="attack.range"
            class="text-ink-2 text-[0.875rem]"
          >{{ t("characters.attacks.range", { normal: distance.format(attack.range.normal), long: distance.format(attack.range.long) }) }}</span>
          <span
            v-if="attack.proficient === false"
            class="text-ink-2 text-[0.875rem]"
          >{{ t("characters.attacks.notProficient") }}</span>
        </li>
      </ul>
    </section>

    <div class="grid gap-6 @3xl:grid-cols-[1fr_2fr]">
      <section>
        <h3 class="mb-2 font-semibold">
          {{ t("characters.sheet.savingThrows") }}
        </h3>
        <ul class="flex flex-col">
          <li
            v-for="row in sheet.savingThrows"
            :key="row.ability"
            class="flex items-center justify-between gap-2 border-b border-line py-1.5"
          >
            <span>
              <span
                aria-hidden="true"
                class="mr-2 text-earth"
              >{{ row.proficient ? PROFICIENCY_MARK.PROFICIENT : PROFICIENCY_MARK.NONE }}</span>
              {{ rules.ability(row.ability) }}
              <span
                v-if="row.proficient"
                class="sr-only"
              >{{ t("characters.sheet.proficient") }}</span>
            </span>
            <EditableValue
              :editable="editable"
              :label="t('characters.sheet.editValue', { value: rules.ability(row.ability) })"
              @edit="editOverride($event, t('characters.sheet.savingThrowOf', { ability: rules.ability(row.ability) }), row, (value) => editing.overrideIn('savingThrows', row.ability, value), { min: -20, max: 30 })"
            >
              <span :class="row.overridden && 'underline decoration-dotted'">{{ signed(row.value) }}</span>
            </EditableValue>
          </li>
        </ul>
      </section>
      <section>
        <h3 class="mb-2 font-semibold">
          {{ t("characters.sheet.skills") }}
        </h3>
        <ul class="grid gap-x-6 @xl:grid-cols-2">
          <li
            v-for="row in sheet.skills"
            :key="row.skill"
            class="flex items-center justify-between gap-2 border-b border-line py-1.5"
          >
            <span>
              <span
                aria-hidden="true"
                class="mr-2 text-earth"
              >{{ PROFICIENCY_MARK[row.proficiency] }}</span>
              {{ rules.skill(row.skill) }}
              <span class="meta">({{ rules.ability(row.ability) }})</span>
              <span
                v-if="row.proficiency !== 'NONE'"
                class="sr-only"
              >
                <!-- i18n-dynamic: characters.sheet.proficiency.* -->
                {{ t(`characters.sheet.proficiency.${row.proficiency}` as never) }}
              </span>
            </span>
            <EditableValue
              :editable="editable"
              :label="t('characters.sheet.editValue', { value: rules.skill(row.skill) })"
              @edit="editOverride($event, rules.skill(row.skill), row, (value) => editing.overrideIn('skills', row.skill, value), { min: -20, max: 30 })"
            >
              <span :class="row.overridden && 'underline decoration-dotted'">{{ signed(row.value) }}</span>
            </EditableValue>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The effects of a spell as templates: per effect whom it hits (one of the spell's targets), how a
 * target resists (attack roll, saving throw with what a success does, or not at all), which other
 * effects must have hit first, and the fields of its kind. Damage and healing take dice that grow
 * per slot level above the spell's, or the dice of a scaling track (cantrips), plus the
 * spellcasting modifier. Effects the templates can't show are listed as kept and can only be removed.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import {
  ABILITIES,
  ADVANTAGE_MODES,
  ADVANTAGE_TARGETS,
  BASE_VALUE_STATS,
  CONDITIONS,
  DAMAGE_TYPES,
  DIE_FACES,
  MODIFIER_STATS,
  MOVEMENT_MODES,
  SENSES,
} from "@/core/rules/vocabulary";
import DistanceInput from "@/modules/campaign-settings/components/DistanceInput.vue";

import type { SpellErrors, SpellForm } from "../spellEditing";
import {
  blankEffect,
  type EffectRow,
  freeKey,
  RESOLUTIONS,
  SAVE_OUTCOMES,
  SPELL_EFFECT_TYPES,
  SPELL_GRANT_TYPES,
  type SpellEffectType,
} from "../spellParts";

const form = defineModel<SpellForm>("form", { required: true });
const props = defineProps<{
  errors: SpellErrors;
  /** Errors at the rows' fields, by path (`effects.0.diceCount`). */
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const labels = useRuleLabels();
// i18n-dynamic: spells.editor.effectTypes.*, spells.editor.resolutions.*, spells.editor.saveOutcomes.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));
const listOf = <V extends string>(values: readonly V[], label: (value: string) => string) => values.map((value) => ({ value, label: label(value) }));
/** The stored value too, when it is none of the template's (shown as it is). */
const statOptions = (stats: readonly string[], current: string) =>
  [...stats, ...(current && !stats.includes(current) ? [current] : [])].map((value) => ({ value, label: labels.stat(value) }));
const level = computed(() => Number(form.value.level) || 0);
const dieOptions = DIE_FACES.map((faces) => ({ value: String(faces), label: labels.dice("", faces) }));
const targetOptions = computed(() => [
  { value: "", label: t("spells.editor.noTarget") },
  ...form.value.targets.map((target, index) => ({
    value: target.key,
    label: [t("spells.editor.targetN", { n: index + 1 }), t(`spells.targetTypes.${target.targetType}`), target.description.trim()].filter(Boolean).join(" · "),
  })),
]);
const trackOptions = computed(() =>
  form.value.scalingTracks.filter((track) => track.valueType === "DIE").map((track) => ({ value: track.key, label: track.key })),
);
const error = (index: number, field: string) => props.partErrors[`effects.${index}.${field}`] ?? "";
/** Errors the API names at parts of an effect the form has no field for (the payload …). */
const otherError = (index: number) =>
  Object.entries(props.partErrors).find(([path]) => {
    const [part, at, field] = path.split(".");
    return part === "effects" && at === String(index) && !(field && field in blankEffect("x"));
  })?.[1] ?? "";

function add(): void {
  form.value.effects = [...form.value.effects, blankEffect(freeKey("effect", form.value.effects))];
}

function remove(index: number): void {
  const key = form.value.effects[index]!.key;
  form.value.effects = form.value.effects
    .filter((_, at) => at !== index)
    .map((row) => ({
      ...row,
      dependsOn: row.dependsOn.filter((other) => other !== key),
      // An effect kept as stored loses the tie too: a new effect may get the key again.
      kept: row.kept ? { ...row.kept, dependsOnEffectKeys: row.kept.dependsOnEffectKeys.filter((other) => other !== key) } : null,
    }));
}

/** A new kind starts from its template; whom it hits and how it is resisted stay. */
function changeType(index: number, type: SpellEffectType): void {
  const row = form.value.effects[index]!;
  form.value.effects[index] = {
    ...blankEffect(row.key, type),
    targetKey: row.targetKey,
    resolution: row.resolution,
    saveAbility: row.saveAbility,
    onSave: row.onSave,
    dependsOn: row.dependsOn,
  };
}

function changeGrantType(row: EffectRow, grantType: EffectRow["grantType"]): void {
  row.grantType = grantType;
  row.grantValue = "";
}

function toggleDependency(row: EffectRow, key: string, on: boolean): void {
  row.dependsOn = on ? [...row.dependsOn, key] : row.dependsOn.filter((other) => other !== key);
}

const damageGrant = (row: EffectRow) => ["RESISTANCE", "IMMUNITY", "VULNERABILITY"].includes(row.grantType);
const conditionGrant = (row: EffectRow) => row.grantType === "CONDITION" || row.grantType === "CONDITION_IMMUNITY";
const effectName = (index: number) => t("spells.editor.effectN", { n: index + 1 });
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("spells.editor.effectsHint") }}
    </p>
    <p
      v-if="!form.effects.length"
      class="text-ink-2"
    >
      {{ t("spells.editor.noEffects") }}
    </p>
    <fieldset
      v-for="(row, index) in form.effects"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ effectName(index) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <FormField
            v-if="!row.kept"
            v-slot="f"
            :label="t('spells.editor.effectType')"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.type"
              :options="options(SPELL_EFFECT_TYPES, 'spells.editor.effectTypes')"
              @update:model-value="changeType(index, $event as SpellEffectType)"
            />
          </FormField>
          <FormField
            v-if="!row.kept"
            v-slot="f"
            :label="t('spells.editor.effectTarget')"
            :error="error(index, 'targetKey')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.targetKey"
              :options="targetOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('spells.editor.removeEffect', { n: index + 1 })"
          @click="remove(index)"
        />
      </div>

      <template v-if="row.kept">
        <p class="text-ink-2">
          {{ t("spells.editor.effectKept") }}
        </p>
        <p
          v-if="error(index, 'targetKey')"
          class="text-danger"
        >
          {{ error(index, "targetKey") }}
        </p>
        <p
          v-if="error(index, 'dependsOn')"
          class="text-danger"
        >
          {{ error(index, "dependsOn") }}
        </p>
      </template>

      <template v-else>
        <!-- How a target resists -->
        <FormField
          v-slot="f"
          :label="t('spells.editor.resolution')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.resolution"
            :options="options(RESOLUTIONS, 'spells.editor.resolutions')"
          />
        </FormField>
        <div
          v-if="row.resolution === 'SAVING_THROW'"
          class="grid gap-4 md:grid-cols-2"
        >
          <FormField
            v-slot="f"
            :label="t('spells.editor.saveAbility')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.saveAbility"
              :options="listOf(ABILITIES, labels.ability)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('spells.editor.onSave')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.onSave"
              :options="options(SAVE_OUTCOMES, 'spells.editor.saveOutcomes')"
            />
          </FormField>
        </div>

        <!-- Damage and healing -->
        <template v-if="row.type === 'DAMAGE' || row.type === 'HEAL'">
          <FormField
            v-if="row.type === 'DAMAGE'"
            v-slot="f"
            :label="t('spells.editor.damageType')"
            required
            :error="error(index, 'damageType')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.damageType"
              :options="listOf(DAMAGE_TYPES, labels.damageType)"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-if="trackOptions.length || row.diceSource === 'TRACK'"
            :label="t('spells.editor.diceSource')"
          >
            <SegmentedControl
              v-model="row.diceSource"
              :options="[
                { value: 'FIXED', label: t('spells.editor.diceSources.FIXED') },
                { value: 'TRACK', label: t('spells.editor.diceSources.TRACK') },
              ]"
              :label="t('spells.editor.diceSource')"
            />
          </FormField>
          <div
            v-if="row.diceSource === 'TRACK'"
            class="grid gap-4 md:grid-cols-2"
          >
            <FormField
              v-slot="f"
              :label="t('spells.editor.diceTrack')"
              :hint="t('spells.editor.diceTrackHint')"
              required
              :error="error(index, 'diceTrack')"
            >
              <SelectInput
                :id="f.id"
                v-model="row.diceTrack"
                :options="trackOptions"
                :placeholder="t('spells.editor.chooseTrack')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <div
            v-else
            class="grid gap-4 md:grid-cols-3"
          >
            <FormField
              v-slot="f"
              :label="t('spells.editor.diceCount')"
              :error="error(index, 'diceCount')"
            >
              <TextInput
                :id="f.id"
                v-model="row.diceCount"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('spells.editor.diceFaces')"
              :error="error(index, 'diceFaces')"
            >
              <SelectInput
                :id="f.id"
                v-model="row.diceFaces"
                :options="[{ value: '', label: t('spells.editor.noDice') }, ...dieOptions]"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-if="level > 0"
              v-slot="f"
              :label="t('spells.editor.perSlot')"
              :hint="t('spells.editor.perSlotHint', { level })"
              :error="error(index, 'perSlot')"
            >
              <TextInput
                :id="f.id"
                v-model="row.perSlot"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <div class="grid gap-4 md:grid-cols-2 md:items-end">
            <FormField
              v-slot="f"
              :label="t('spells.editor.flatAmount')"
              :error="error(index, 'amount')"
            >
              <TextInput
                :id="f.id"
                v-model="row.amount"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <CheckBox
              v-model="row.addModifier"
              class="md:mb-3"
              :label="t('spells.editor.addModifier')"
            />
          </div>
        </template>

        <!-- Something granted: a condition, a resistance … -->
        <template v-else-if="row.type === 'GRANT'">
          <div class="grid gap-4 md:grid-cols-2">
            <FormField
              v-slot="f"
              :label="t('spells.editor.grantType')"
            >
              <SelectInput
                :id="f.id"
                :model-value="row.grantType"
                :options="listOf(SPELL_GRANT_TYPES, labels.grantType)"
                @update:model-value="changeGrantType(row, $event as EffectRow['grantType'])"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="damageGrant(row) ? t('spells.editor.damageType') : conditionGrant(row) ? t('spells.editor.condition') : row.grantType === 'SENSE' ? t('spells.editor.sense') : t('spells.editor.grantValue')"
              required
              :error="error(index, 'grantValue')"
            >
              <SelectInput
                v-if="damageGrant(row) || conditionGrant(row) || row.grantType === 'SENSE'"
                :id="f.id"
                v-model="row.grantValue"
                :options="damageGrant(row) ? listOf(DAMAGE_TYPES, labels.damageType) : conditionGrant(row) ? listOf(CONDITIONS, labels.condition) : listOf(SENSES, labels.sense)"
                :placeholder="t('spells.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
              <TextInput
                v-else
                :id="f.id"
                v-model="row.grantValue"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-if="row.grantType === 'SENSE'"
              v-slot="f"
              :label="t('spells.editor.senseRange')"
              :error="error(index, 'senseRange')"
            >
              <DistanceInput
                :id="f.id"
                v-model="row.senseRange"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
        </template>

        <!-- Bonus, set value -->
        <div
          v-else-if="row.type === 'MODIFIER' || row.type === 'BASE_VALUE'"
          class="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        >
          <FormField
            v-slot="f"
            :label="t('spells.editor.stat')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.stat"
              :options="statOptions(row.type === 'MODIFIER' ? MODIFIER_STATS : BASE_VALUE_STATS, row.stat)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="row.type === 'MODIFIER' ? t('spells.editor.modifier') : t('spells.editor.baseValue')"
            required
            :error="error(index, 'amount')"
          >
            <TextInput
              :id="f.id"
              v-model="row.amount"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>

        <!-- Advantage or disadvantage -->
        <div
          v-else-if="row.type === 'ADVANTAGE'"
          class="grid gap-4 md:grid-cols-2"
        >
          <FormField :label="t('spells.editor.advantageMode')">
            <SegmentedControl
              v-model="row.mode"
              :options="listOf(ADVANTAGE_MODES, labels.advantageMode)"
              :label="t('spells.editor.advantageMode')"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('spells.editor.advantageOn')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.stat"
              :options="statOptions(ADVANTAGE_TARGETS, row.stat)"
            />
          </FormField>
        </div>

        <!-- Movement -->
        <div
          v-else-if="row.type === 'MOVEMENT'"
          class="grid gap-4 md:grid-cols-2"
        >
          <FormField
            v-slot="f"
            :label="t('spells.editor.movementMode')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.movementMode"
              :options="listOf(MOVEMENT_MODES, labels.movementMode)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('spells.editor.movementDistance')"
            required
            :error="error(index, 'amount')"
          >
            <DistanceInput
              :id="f.id"
              v-model="row.amount"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>

        <!-- Note -->
        <FormField
          v-else
          v-slot="f"
          :label="t('spells.editor.message')"
          required
          :error="error(index, 'message')"
        >
          <TextInput
            :id="f.id"
            v-model="row.message"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>

        <!-- Riders: only after other effects -->
        <fieldset
          v-if="form.effects.length > 1"
          class="flex flex-col gap-1"
        >
          <legend class="text-sm font-semibold text-ink">
            {{ t("spells.editor.dependsOn") }}
          </legend>
          <p class="meta">
            {{ t("spells.editor.dependsOnHint") }}
          </p>
          <div class="flex flex-wrap gap-x-5 gap-y-1">
            <template
              v-for="(other, otherIndex) in form.effects"
              :key="other.key"
            >
              <CheckBox
                v-if="other.key !== row.key"
                :model-value="row.dependsOn.includes(other.key)"
                :label="effectName(otherIndex)"
                @update:model-value="toggleDependency(row, other.key, $event)"
              />
            </template>
          </div>
          <p
            v-if="error(index, 'dependsOn')"
            class="text-danger"
          >
            {{ error(index, "dependsOn") }}
          </p>
        </fieldset>
      </template>
      <p
        v-if="otherError(index)"
        class="text-danger"
      >
        {{ otherError(index) }}
      </p>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.effects.length >= 50"
        @click="add"
      >
        {{ t("spells.editor.addEffect") }}
      </BaseButton>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The effects of an item as templates: per effect its kind (bonus, set value, advantage, grant,
 * healing, damage, movement, note), when it works and the fields of its kind. Effects the
 * templates can't show (a condition or formula) are listed as kept and can only be removed.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import {
  ADVANTAGE_TARGETS,
  BASE_VALUE_STATS,
  CONDITIONS,
  DAMAGE_TYPES,
  DIE_FACES,
  isAbilityScore,
  MODIFIER_STATS,
  MOVEMENT_MODES,
  SENSES,
} from "@/core/rules/vocabulary";
import DistanceInput from "@/modules/campaign-settings/components/DistanceInput.vue";

import type { ItemForm } from "../itemEditing";
import {
  blankEffect,
  EFFECT_ACTIVATIONS,
  EFFECT_TYPES,
  type EffectRow,
  type EffectType,
  freeKey,
  GRANT_TYPES,
  ON_USE_TYPES,
} from "../itemParts";

const form = defineModel<ItemForm>("form", { required: true });
const props = defineProps<{
  /** Errors at the rows' fields, by path (`effects.0.amount`). */
  errors: Record<string, string>;
}>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const statLabel = rules.stat;

// i18n-dynamic: items.parts.types.*, items.parts.activations.*, common.rules.advantageModes.*, common.rules.grantTypes.*, common.rules.conditions.*, common.rules.senses.*, common.rules.movementModes.*, common.rules.damageTypes.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));
/** The stored value too, when it is none of the template's (shown as it is). */
const statOptions = (stats: readonly string[], current: string) =>
  [...stats, ...(current && !stats.includes(current) ? [current] : [])].map((value) => ({ value, label: statLabel(value) }));
const dieOptions = computed(() => DIE_FACES.map((faces) => ({ value: String(faces), label: rules.dice("", faces) })));
const typeOptions = computed(() => options(EFFECT_TYPES, "items.parts.types"));
const activationOptions = computed(() => options(EFFECT_ACTIVATIONS, "items.parts.activations"));
const charged = computed(() => form.value.chargesMaximum.trim() !== "");
const error = (index: number, field: keyof EffectRow) => props.errors[`effects.${index}.${field}`] ?? "";

function add(): void {
  form.value.effects = [...form.value.effects, blankEffect(freeKey("effect", form.value.effects))];
}

function remove(index: number): void {
  form.value.effects = form.value.effects.filter((_, at) => at !== index);
}

/** A new kind starts from its template; healing and damage happen on use. */
function changeType(index: number, type: EffectType): void {
  const row = form.value.effects[index]!;
  const fresh = blankEffect(row.key, type);
  form.value.effects[index] = {
    ...fresh,
    label: row.label,
    activation: ON_USE_TYPES.has(type) ? "ON_USE" : row.activation === "ON_USE" ? "EQUIPPED" : row.activation,
    chargeCost: row.chargeCost,
  };
}

/** What a resistance, immunity or sense names changes with the kind of grant. */
function changeGrantType(row: EffectRow, grantType: EffectRow["grantType"]): void {
  row.grantType = grantType;
  row.grantValue = "";
}

const damageGrant = (row: EffectRow) => ["RESISTANCE", "IMMUNITY", "VULNERABILITY"].includes(row.grantType);
</script>

<template>
  <div class="flex flex-col gap-3">
    <p
      v-if="!form.effects.length"
      class="text-ink-2"
    >
      {{ t("items.parts.emptyEffects") }}
    </p>
    <fieldset
      v-for="(row, index) in form.effects"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("items.parts.effectN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
          <FormField
            v-if="!row.kept"
            v-slot="f"
            :label="t('items.parts.type')"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.type"
              :options="typeOptions"
              @update:model-value="changeType(index, $event as EffectType)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('items.parts.activation')"
            :error="error(index, 'activation')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.activation"
              :options="activationOptions"
              :disabled="!!row.kept"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('items.parts.removeEffect', { n: index + 1 })"
          @click="remove(index)"
        />
      </div>

      <p
        v-if="row.kept"
        class="text-ink-2"
      >
        <strong
          v-if="row.kept.label"
          class="text-heading"
        >{{ row.kept.label }}</strong>
        {{ t("items.parts.kept") }}
      </p>

      <template v-else>
        <!-- Bonus or penalty, set value -->
        <div
          v-if="row.type === 'MODIFIER' || row.type === 'BASE_VALUE'"
          class="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        >
          <FormField
            v-slot="f"
            :label="t('items.parts.stat')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.stat"
              :options="statOptions(row.type === 'MODIFIER' ? MODIFIER_STATS : BASE_VALUE_STATS, row.stat)"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="row.type === 'MODIFIER' ? t('items.parts.modifier') : t('items.parts.baseValue')"
            :hint="row.type === 'MODIFIER' ? t('items.parts.modifierHint') : undefined"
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
          <FormField
            v-if="row.type === 'MODIFIER' && isAbilityScore(row.stat)"
            v-slot="f"
            :label="t('items.parts.maximumScore')"
            :hint="t('items.parts.maximumScoreHint')"
            :error="error(index, 'maximumScore')"
          >
            <TextInput
              :id="f.id"
              v-model="row.maximumScore"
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
          <FormField :label="t('items.parts.mode')">
            <SegmentedControl
              v-model="row.mode"
              :options="options(['ADVANTAGE', 'DISADVANTAGE'] as const, 'common.rules.advantageModes')"
              :label="t('items.parts.mode')"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('items.parts.on')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.stat"
              :options="statOptions(ADVANTAGE_TARGETS, row.stat)"
            />
          </FormField>
        </div>

        <!-- Grants: resistance, immunity, sense, language, proficiency -->
        <div
          v-else-if="row.type === 'GRANT'"
          class="grid gap-4 md:grid-cols-2"
        >
          <FormField
            v-slot="f"
            :label="t('items.parts.grantType')"
          >
            <SelectInput
              :id="f.id"
              :model-value="row.grantType"
              :options="options(GRANT_TYPES, 'common.rules.grantTypes')"
              @update:model-value="changeGrantType(row, $event as EffectRow['grantType'])"
            />
          </FormField>
          <FormField
            v-if="damageGrant(row)"
            v-slot="f"
            :label="t('items.editor.damageType')"
            required
            :error="error(index, 'grantValue')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.grantValue"
              :options="options(DAMAGE_TYPES, 'common.rules.damageTypes')"
              :placeholder="t('items.editor.choose')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-else-if="row.grantType === 'CONDITION_IMMUNITY'"
            v-slot="f"
            :label="t('items.parts.condition')"
            required
            :error="error(index, 'grantValue')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.grantValue"
              :options="options(CONDITIONS, 'common.rules.conditions')"
              :placeholder="t('items.editor.choose')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <div
            v-else-if="row.grantType === 'SENSE'"
            class="grid grid-cols-2 gap-4"
          >
            <FormField
              v-slot="f"
              :label="t('items.parts.sense')"
              required
              :error="error(index, 'grantValue')"
            >
              <SelectInput
                :id="f.id"
                v-model="row.grantValue"
                :options="options(SENSES, 'common.rules.senses')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.parts.senseRange')"
              required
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
          <FormField
            v-else
            v-slot="f"
            :label="row.grantType === 'LANGUAGE' ? t('items.parts.language') : t('items.parts.proficiency')"
            required
            :error="error(index, 'grantValue')"
          >
            <TextInput
              :id="f.id"
              v-model="row.grantValue"
              :placeholder="row.grantType === 'PROFICIENCY' ? t('items.parts.proficiencyPlaceholder') : undefined"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>

        <!-- Healing and damage on use -->
        <div
          v-else-if="row.type === 'HEAL' || row.type === 'DAMAGE'"
          class="grid gap-4"
          :class="row.type === 'DAMAGE' ? 'md:grid-cols-4' : 'md:grid-cols-3'"
        >
          <FormField
            v-slot="f"
            :label="t('items.editor.diceCount')"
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
            :label="t('items.editor.diceFaces')"
            :error="error(index, 'diceFaces')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.diceFaces"
              :options="dieOptions"
              :placeholder="t('items.editor.choose')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('items.parts.bonus')"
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
          <FormField
            v-if="row.type === 'DAMAGE'"
            v-slot="f"
            :label="t('items.editor.damageType')"
            required
            :error="error(index, 'damageType')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.damageType"
              :options="options(DAMAGE_TYPES, 'common.rules.damageTypes')"
              :placeholder="t('items.editor.choose')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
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
            :label="t('items.parts.movementMode')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.movementMode"
              :options="options(MOVEMENT_MODES, 'common.rules.movementModes')"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('items.parts.distance')"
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
          :label="t('items.parts.message')"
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

        <div class="grid gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('items.parts.label')"
            :hint="t('items.parts.labelHint')"
            :error="error(index, 'label')"
          >
            <TextInput
              :id="f.id"
              v-model="row.label"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-if="row.activation === 'ON_USE' && (charged || row.chargeCost.trim() !== '0')"
            v-slot="f"
            :label="t('items.parts.chargeCost')"
            :error="error(index, 'chargeCost')"
          >
            <TextInput
              :id="f.id"
              v-model="row.chargeCost"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
      </template>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        @click="add"
      >
        {{ t("items.parts.addEffect") }}
      </BaseButton>
    </div>
  </div>
</template>

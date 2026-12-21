<script setup lang="ts">
/**
 * One trait or action of a stat block in an editor: name, kind, what limits its use (recharge, uses
 * per day, cost of a legendary action), its text and, for actions, an attack with to-hit bonus,
 * reach or range and up to four damage parts. Folded to its name until opened.
 */
import { computed, useId } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { DAMAGE_TYPES } from "@/core/rules/vocabulary";
import DistanceInput from "@/modules/campaign-settings/components/DistanceInput.vue";

import { ATTACK_TYPES, DAMAGE_DIE_FACES, TRAIT_KINDS } from "../model";
import { blankDamage, type TraitRow } from "../statBlockEditing";

const row = defineModel<TraitRow>({ required: true });
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  /** Issues by field path; this row's start with `traits.<key>.`. */
  errors: Record<string, string>;
  first: boolean;
  last: boolean;
}>();
const emit = defineEmits<{ remove: []; move: [by: -1 | 1] }>();

// i18n-dynamic: actors.traitKind.*, actors.attackTypes.*
const { t } = useAppI18n();
const rules = useRuleLabels();
const id = useId();
const error = (field: string) => props.errors[`traits.${row.value.key}.${field}`] ?? "";
const failing = computed(() => Object.keys(props.errors).some((path) => path.startsWith(`traits.${row.value.key}.`)));

const kindOptions = computed(() => TRAIT_KINDS.map((value) => ({ value, label: t(`actors.traitKind.${value}`) })));
const attackOptions = computed(() => ATTACK_TYPES.map((value) => ({ value, label: t(`actors.attackTypes.${value}`) })));
const faceOptions = computed(() => DAMAGE_DIE_FACES.map((value) => ({ value: String(value), label: rules.dice("", value) })));
const damageOptions = computed(() => DAMAGE_TYPES.map((value) => ({ value, label: rules.damageType(value) })));
const melee = computed(() => row.value.attack.type.startsWith("MELEE"));
const title = computed(() => row.value.name.trim() || t("actors.editor.unnamedTrait"));

function addDamage(): void {
  const used = new Set(row.value.attack.damage.map((entry) => entry.key));
  let index = row.value.attack.damage.length + 1;
  while (used.has(`d${index}`)) index += 1;
  row.value.attack.damage = [...row.value.attack.damage, blankDamage(`d${index}`)];
}
</script>

<template>
  <div
    class="card-sunk flex flex-col"
    :class="failing && 'ring-1 ring-danger'"
  >
    <div class="flex items-center gap-2 p-2 pl-3">
      <button
        type="button"
        class="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2 text-left"
        :aria-expanded="open"
        :aria-controls="`${id}-body`"
        @click="open = !open"
      >
        <Icon
          :name="open ? 'ui-chevron-down' : 'ui-chevron-right'"
          :size="16"
        />
        <span class="min-w-0 max-w-[calc(100%-1.75rem)] truncate font-semibold">{{ title }}</span>
        <span
          v-if="row.hasAttack && row.kind !== 'TRAIT'"
          class="meta shrink-0"
        >{{ t(`actors.attackTypes.${row.attack.type}`) }}</span>
      </button>
      <IconButton
        icon="ui-chevron-up"
        size="sm"
        :disabled="first"
        :label="t('actors.editor.moveUp', { name: title })"
        @click="emit('move', -1)"
      />
      <IconButton
        icon="ui-chevron-down"
        size="sm"
        :disabled="last"
        :label="t('actors.editor.moveDown', { name: title })"
        @click="emit('move', 1)"
      />
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        :label="t('actors.editor.removeTrait', { name: title })"
        @click="emit('remove')"
      />
    </div>

    <div
      v-show="open"
      :id="`${id}-body`"
      class="flex flex-col gap-4 border-t border-line px-3 pt-3 pb-4"
    >
      <div class="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <FormField
          v-slot="f"
          :label="t('actors.editor.traitName')"
          required
          :error="error('name')"
        >
          <TextInput
            :id="f.id"
            v-model="row.name"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.traitKind')"
        >
          <SelectInput
            :id="f.id"
            v-model="row.kind"
            :options="kindOptions"
          />
        </FormField>
      </div>
      <div class="grid gap-4 md:grid-cols-3">
        <FormField
          v-slot="f"
          :label="t('actors.editor.recharge')"
          :hint="t('actors.editor.rechargeHint')"
          :error="error('recharge')"
        >
          <TextInput
            :id="f.id"
            v-model="row.recharge"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('actors.editor.usesPerDay')"
          :error="error('usesPerDay')"
        >
          <TextInput
            :id="f.id"
            v-model="row.usesPerDay"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-if="row.kind === 'LEGENDARY'"
          v-slot="f"
          :label="t('actors.editor.legendaryCost')"
          :error="error('legendaryCost')"
        >
          <TextInput
            :id="f.id"
            v-model="row.legendaryCost"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>

      <template v-if="row.kind !== 'TRAIT'">
        <ToggleSwitch
          v-model="row.hasAttack"
          :label="t('actors.editor.hasAttack')"
          :description="t('actors.editor.hasAttackHint')"
        />
        <div
          v-if="row.hasAttack"
          class="flex flex-col gap-4"
        >
          <div class="grid gap-4 md:grid-cols-2">
            <FormField
              v-slot="f"
              :label="t('actors.editor.attackType')"
            >
              <SelectInput
                :id="f.id"
                v-model="row.attack.type"
                :options="attackOptions"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('actors.editor.toHit')"
              required
              :error="error('attack.toHit')"
            >
              <TextInput
                :id="f.id"
                v-model="row.attack.toHit"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                :aria-required="f.required || undefined"
              />
            </FormField>
            <FormField
              v-if="melee"
              v-slot="f"
              :label="t('actors.editor.reach')"
              required
              :error="error('attack.reachFeet')"
            >
              <DistanceInput
                :id="f.id"
                v-model="row.attack.reachFeet"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                :aria-required="f.required || undefined"
              />
            </FormField>
            <template v-else>
              <FormField
                v-slot="f"
                :label="t('actors.editor.range')"
                required
                :error="error('attack.rangeFeet')"
              >
                <DistanceInput
                  :id="f.id"
                  v-model="row.attack.rangeFeet"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                  :aria-required="f.required || undefined"
                />
              </FormField>
              <FormField
                v-slot="f"
                :label="t('actors.editor.longRange')"
                :error="error('attack.longRangeFeet')"
              >
                <DistanceInput
                  :id="f.id"
                  v-model="row.attack.longRangeFeet"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </template>
          </div>

          <fieldset class="flex flex-col gap-2">
            <legend class="text-sm font-semibold text-ink">
              {{ t("actors.editor.damage") }}
            </legend>
            <p
              v-if="error('attack.damage')"
              class="text-danger"
              role="alert"
            >
              {{ error("attack.damage") }}
            </p>
            <div
              v-for="(damage, index) in row.attack.damage"
              :key="damage.key"
              class="flex flex-col gap-1"
            >
              <div class="flex flex-wrap items-center gap-2">
                <TextInput
                  v-model="damage.dice"
                  inputmode="numeric"
                  class="w-20"
                  :placeholder="t('actors.editor.diceCount')"
                  :aria-label="t('actors.editor.diceCountN', { n: index + 1 })"
                  :invalid="!!error(`attack.damage.${index}`)"
                />
                <SelectInput
                  v-model="damage.faces"
                  class="w-24"
                  :options="faceOptions"
                  :aria-label="t('actors.editor.dieN', { n: index + 1 })"
                />
                <TextInput
                  v-model="damage.bonus"
                  inputmode="numeric"
                  class="w-24"
                  :placeholder="t('actors.editor.damageBonus')"
                  :aria-label="t('actors.editor.damageBonusN', { n: index + 1 })"
                  :invalid="!!error(`attack.damage.${index}`)"
                />
                <SelectInput
                  v-model="damage.damageType"
                  class="min-w-40 flex-1"
                  :options="damageOptions"
                  :aria-label="t('actors.editor.damageTypeN', { n: index + 1 })"
                />
                <IconButton
                  icon="aktion-loeschen"
                  size="sm"
                  :disabled="row.attack.damage.length === 1"
                  :label="t('actors.editor.removeDamage', { n: index + 1 })"
                  @click="row.attack.damage = row.attack.damage.filter((entry) => entry.key !== damage.key)"
                />
              </div>
              <p
                v-if="error(`attack.damage.${index}`)"
                class="text-danger"
                role="alert"
              >
                {{ error(`attack.damage.${index}`) }}
              </p>
            </div>
            <BaseButton
              v-if="row.attack.damage.length < 4"
              icon="aktion-hinzufuegen"
              size="sm"
              class="self-start"
              @click="addDamage"
            >
              {{ t("actors.editor.addDamage") }}
            </BaseButton>
            <p class="meta">
              {{ t("actors.editor.damageHint") }}
            </p>
          </fieldset>
        </div>
      </template>

      <FormField
        v-slot="f"
        :label="t('actors.editor.traitText')"
        :hint="t('actors.editor.traitTextHint')"
        :error="error('description')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="row.description"
          :invalid="f.invalid"
        />
      </FormField>
    </div>
  </div>
</template>

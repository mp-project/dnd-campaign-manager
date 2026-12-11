<script setup lang="ts">
/**
 * One spell an item casts: the spell (from the catalog, with a warning when it can't be followed
 * any longer), its charges per cast, the level it is cast at, and save DC and attack bonus (empty:
 * the wielder's own), plus when it can be cast.
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { PASSIVE_ACTIVATIONS, type SpellRow } from "../itemParts";

const row = defineModel<SpellRow>({ required: true });
const props = defineProps<{
  campaignId: string;
  index: number;
  charged: boolean;
  errors: Record<string, string>;
}>();
const emit = defineEmits<{ remove: [] }>();

const { t } = useAppI18n();
const error = (field: keyof SpellRow) => props.errors[`spells.${props.index}.${field}`] ?? "";
// i18n-dynamic: items.parts.activations.*
const activationOptions = computed(() => PASSIVE_ACTIVATIONS.map((value) => ({ value, label: t(`items.parts.activations.${value}`) })));
</script>

<template>
  <fieldset class="card-sunk flex flex-col gap-4 p-4">
    <legend class="sr-only">
      {{ t("items.parts.spellN", { n: index + 1 }) }}
    </legend>
    <div class="flex items-start gap-3">
      <FormField
        :label="t('items.parts.spell')"
        required
        :error="error('spellAssetId')"
        class="min-w-0 flex-1"
      >
        <ContentReferenceInput
          :id="`spell-${row.key}`"
          v-model="row.spellAssetId"
          hide-remove
          :campaign-id="campaignId"
          :types="['SPELL']"
          icon="nav-zauber"
          :hint="t('items.parts.spellSearch')"
          :invalid="!!error('spellAssetId')"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('items.parts.removeSpell', { n: index + 1 })"
        @click="emit('remove')"
      />
    </div>
    <div class="grid gap-4 md:grid-cols-2">
      <FormField
        v-slot="f"
        :label="t('items.parts.spellActivation')"
        :error="error('activation')"
      >
        <SelectInput
          :id="f.id"
          v-model="row.activation"
          :options="activationOptions"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-if="charged || row.chargeCost.trim() !== '0'"
        v-slot="f"
        :label="t('items.parts.chargeCost')"
        :error="error('chargeCost')"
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
    <div class="grid gap-4 md:grid-cols-3">
      <FormField
        v-slot="f"
        :label="t('items.parts.castAtLevel')"
        :hint="t('items.parts.castAtLevelHint')"
        :error="error('castAtLevel')"
      >
        <TextInput
          :id="f.id"
          v-model="row.castAtLevel"
          inputmode="numeric"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('items.parts.saveDc')"
        :hint="t('items.parts.ownValuesHint')"
        :error="error('saveDc')"
      >
        <TextInput
          :id="f.id"
          v-model="row.saveDc"
          inputmode="numeric"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('items.parts.attackBonus')"
        :hint="t('items.parts.ownValuesHint')"
        :error="error('attackBonus')"
      >
        <TextInput
          :id="f.id"
          v-model="row.attackBonus"
          inputmode="numeric"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
    </div>
  </fieldset>
</template>

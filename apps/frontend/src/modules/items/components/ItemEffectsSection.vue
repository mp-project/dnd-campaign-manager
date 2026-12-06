<script setup lang="ts">
/**
 * The editor section "Wirkungen": what the item does (`ItemEffects`), the features it grants and
 * the spells it casts, each under its own heading with the button that adds one.
 */
import { computed, useId } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import SelectInput from "@/components/base/SelectInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import FeatureGrantRow from "@/modules/features/components/FeatureGrantRow.vue";

import type { ItemErrors, ItemForm } from "../itemEditing";
import { freeKey, PASSIVE_ACTIVATIONS } from "../itemParts";
import ItemEffects from "./ItemEffects.vue";
import ItemSpellRow from "./ItemSpellRow.vue";

const form = defineModel<ItemForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: ItemErrors;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
// i18n-dynamic: items.parts.activations.*
const activationOptions = PASSIVE_ACTIVATIONS.map((value) => ({ value, label: t(`items.parts.activations.${value}`) }));
const headingId = useId();
const charged = computed(() => form.value.chargesMaximum.trim() !== "");

const parts: { id: "effects" | "featureGrants" | "spells"; title: "effects" | "features" | "spells"; icon: IconName }[] = [
  { id: "effects", title: "effects", icon: "ui-sparkle" },
  { id: "featureGrants", title: "features", icon: "nav-talente" },
  { id: "spells", title: "spells", icon: "nav-zauber" },
];

function addGrant(): void {
  form.value.featureGrants = [
    ...form.value.featureGrants,
    { key: freeKey("feature", form.value.featureGrants), featureAssetId: null, operation: "GRANT", targetFeatureAssetId: null, activation: "EQUIPPED", bindings: [] },
  ];
}

function addSpell(): void {
  form.value.spells = [
    ...form.value.spells,
    { key: freeKey("spell", form.value.spells), spellAssetId: null, chargeCost: charged.value ? "1" : "0", castAtLevel: "", saveDc: "", attackBonus: "", activation: "EQUIPPED" },
  ];
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <section
      v-for="(part, position) in parts"
      :key="part.id"
      class="flex flex-col gap-3"
      :class="{ 'border-t border-line pt-5': position > 0 }"
      :aria-labelledby="`${headingId}-${part.id}`"
    >
      <div>
        <h3
          :id="`${headingId}-${part.id}`"
          class="editor-subheading"
        >
          <Icon
            :name="part.icon"
            :size="20"
          />
          <!-- i18n-dynamic: items.parts.* -->
          {{ t(`items.parts.${part.title}`) }}
        </h3>
        <p class="meta">
          <!-- i18n-dynamic: items.parts.* -->
          {{ t(`items.parts.${part.title}Hint`) }}
        </p>
      </div>
      <InfoNote
        v-if="errors[part.id]"
        tone="danger"
      >
        {{ errors[part.id] }}
      </InfoNote>

      <ItemEffects
        v-if="part.id === 'effects'"
        v-model:form="form"
        :errors="partErrors"
      />

      <template v-else-if="part.id === 'featureGrants'">
        <p
          v-if="!form.featureGrants.length"
          class="text-ink-2"
        >
          {{ t("items.parts.emptyFeatures") }}
        </p>
        <FeatureGrantRow
          v-for="(grant, index) in form.featureGrants"
          :key="grant.key"
          :model-value="grant"
          :campaign-id="campaignId"
          :index="index"
          :errors="partErrors"
          @remove="form.featureGrants = form.featureGrants.filter((_, at) => at !== index)"
        >
          <template #options>
            <FormField
              v-slot="f"
              :label="t('items.parts.activation')"
              :error="props.partErrors[`featureGrants.${index}.activation`] ?? ''"
            >
              <SelectInput
                :id="f.id"
                v-model="grant.activation"
                :options="activationOptions"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </template>
        </FeatureGrantRow>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            @click="addGrant"
          >
            {{ t("items.parts.addFeature") }}
          </BaseButton>
        </div>
      </template>

      <template v-else>
        <p
          v-if="!form.spells.length"
          class="text-ink-2"
        >
          {{ t("items.parts.emptySpells") }}
        </p>
        <ItemSpellRow
          v-for="(spell, index) in form.spells"
          :key="spell.key"
          v-model="form.spells[index]!"
          :campaign-id="campaignId"
          :index="index"
          :charged="charged"
          :errors="partErrors"
          @remove="form.spells = form.spells.filter((_, at) => at !== index)"
        />
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            @click="addSpell"
          >
            {{ t("items.parts.addSpell") }}
          </BaseButton>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.editor-subheading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-family: var(--font-heading);
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>

<script setup lang="ts">
/**
 * The spells a subclass gives at a class level (domain, oath, circle or patron spells): always
 * prepared (not counted against the limit) or added to the list the character chooses from. Only
 * for casters: the class casts spells, or the subclass brings its own spellcasting.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { blankSpellGrant, SPELL_GRANT_MODES, type SubclassErrorField, type SubclassForm } from "../subclassEditing";

const form = defineModel<SubclassForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Record<SubclassErrorField, string>;
  partErrors: Record<string, string>;
}>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: classes.subclasses.editor.spellModes.*
const modeOptions = computed(() => SPELL_GRANT_MODES.map((value) => ({ value, label: t(`classes.subclasses.editor.spellModes.${value}`) })));

function addSpell(): void {
  const last = form.value.spells[form.value.spells.length - 1];
  form.value.spells = [...form.value.spells, blankSpellGrant(form.value.spells, last?.level ?? form.value.selectionLevel)];
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("classes.subclasses.editor.spellsHint") }}
    </p>
    <InfoNote
      v-if="errors.spells && !Object.keys(partErrors).some((path) => path.startsWith('spells.'))"
      tone="danger"
    >
      {{ errors.spells }}
    </InfoNote>
    <p
      v-if="!form.spells.length"
      class="text-ink-2"
    >
      {{ t("classes.subclasses.editor.noSpells") }}
    </p>
    <div
      v-for="(spell, index) in form.spells"
      :key="spell.key"
      class="grid gap-3 rounded-card border border-line bg-parchment-sunk p-4 md:grid-cols-[6rem_minmax(0,1fr)_minmax(0,14rem)_auto] md:items-start"
    >
      <FormField
        v-slot="f"
        :label="t('classes.dialog.level')"
        required
        :error="error(`spells.${index}.level`)"
      >
        <TextInput
          :id="f.id"
          v-model="spell.level"
          inputmode="numeric"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('classes.subclasses.editor.spell')"
        required
        :error="error(`spells.${index}.spellAssetId`)"
      >
        <ContentReferenceInput
          :id="f.id"
          v-model="spell.spellAssetId"
          hide-remove
          :campaign-id="campaignId"
          :types="['SPELL']"
          icon="nav-zauber"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('classes.subclasses.editor.spellMode')"
      >
        <SelectInput
          :id="f.id"
          v-model="spell.mode"
          :options="modeOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="md:mt-7"
        :label="t('classes.subclasses.editor.removeSpell')"
        @click="form.spells = form.spells.filter((_, at) => at !== index)"
      />
    </div>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.spells.length >= 100"
        @click="addSpell"
      >
        {{ t("classes.subclasses.editor.addSpell") }}
      </BaseButton>
    </div>
  </div>
</template>

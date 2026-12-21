<script setup lang="ts">
/**
 * The spells a list holds (`spellIds`, asset ids): a search to add one, then the chosen ones by
 * their current name, newest first, each removable. Spells the list can no longer reach (archived,
 * not readable) say why.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import FormField from "@/components/base/FormField.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import { useReferences, warningOf } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { SpellListErrors, SpellListForm } from "../spellListEditing";

const form = defineModel<SpellListForm>("form", { required: true });
const props = defineProps<{ campaignId: string; errors: SpellListErrors }>();

const { t } = useAppI18n();
const references = useReferences(() => props.campaignId, () => form.value.spellIds);
/** Newest first, so a spell just added is in view. */
const shown = computed(() => [...form.value.spellIds].reverse());

function add(id: string | null): void {
  if (id && !form.value.spellIds.includes(id)) form.value.spellIds = [...form.value.spellIds, id];
}
function remove(id: string): void {
  form.value.spellIds = form.value.spellIds.filter((entry) => entry !== id);
}
const nameOf = (id: string) => {
  const state = references.get(id);
  return state?.available ? state.name : t("spells.lists.unknownSpell");
};
</script>

<template>
  <div class="flex flex-col gap-3">
    <FormField
      v-slot="f"
      :label="t('spells.lists.addSpell')"
      name="spellIds"
      :hint="t('spells.lists.addSpellHint')"
      :error="errors.spellIds"
    >
      <ContentReferenceInput
        :id="f.id"
        hide-remove
        :model-value="null"
        :campaign-id="campaignId"
        :types="['SPELL']"
        icon="nav-zauber"
        :exclude="form.spellIds"
        :invalid="f.invalid"
        @update:model-value="add"
      />
    </FormField>
    <p class="meta">
      {{ t("spells.lists.entries", form.spellIds.length, { count: form.spellIds.length }) }}
    </p>
    <ul
      v-if="shown.length"
      class="flex flex-col"
    >
      <li
        v-for="id in shown"
        :key="id"
        class="flex items-start gap-2 border-b border-line py-1.5"
      >
        <Icon
          name="nav-zauber"
          :size="16"
          class="mt-1 shrink-0 text-brand"
        />
        <div class="min-w-0 flex-1">
          <span class="font-semibold">{{ nameOf(id) }}</span>
          <UnavailableNote
            v-if="warningOf(references.get(id))"
            :reason="warningOf(references.get(id))!"
          />
        </div>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          :label="t('spells.lists.removeSpell', { name: nameOf(id) })"
          @click="remove(id)"
        />
      </li>
    </ul>
  </div>
</template>

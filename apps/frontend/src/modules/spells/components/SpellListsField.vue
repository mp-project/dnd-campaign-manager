<script setup lang="ts">
/**
 * The spell lists a spell names itself (`spellListIds`): a custom spell may join a list of the
 * ruleset for this campaign. Lists that hold the spell as their own entry are changed at the list;
 * they are named below for orientation.
 */
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { spellListsOfSpellQuery } from "../queries";
import type { SpellErrors, SpellForm } from "../spellEditing";

const form = defineModel<SpellForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  /** The stored spell; null while it is new. */
  spellId: string | null;
  errors: SpellErrors;
}>();

const { t } = useAppI18n();
/** Rows being filled in (null until a list is chosen); the chosen ones are `spellListIds`. */
const rows = computed(() => form.value.spellListIds);
const memberships = useCampaignQuery(
  () => props.campaignId,
  (id) => spellListsOfSpellQuery(id, props.spellId ?? ""),
  () => !!props.spellId,
);
/** Lists holding the spell as an entry: not changeable here. */
const entryOf = computed(() =>
  (memberships.data.value?.lists ?? []).filter((list) => list.membership !== "NAMED_BY_SPELL").map((list) => list.name),
);

function choose(index: number, id: string | null): void {
  const ids = [...form.value.spellListIds];
  if (id === null) ids.splice(index, 1);
  else ids[index] = id;
  form.value.spellListIds = ids;
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ t("spells.editor.listsHint") }}
    </p>
    <p
      v-if="errors.spellListIds"
      class="text-danger"
    >
      {{ errors.spellListIds }}
    </p>
    <div
      v-for="(id, index) in rows"
      :key="id"
      class="flex items-start gap-2"
    >
      <FormField
        :label="t('spells.editor.listN', { n: index + 1 })"
        class="min-w-0 flex-1"
      >
        <ContentReferenceInput
          :id="`spell-list-${index}`"
          hide-remove
          :model-value="id"
          :campaign-id="campaignId"
          :types="['SPELL_LIST']"
          icon="nav-zauber"
          :hint="t('spells.editor.listSearch')"
          :exclude="rows"
          @update:model-value="choose(index, $event)"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="mt-7"
        :label="t('spells.editor.removeList', { n: index + 1 })"
        @click="choose(index, null)"
      />
    </div>
    <FormField :label="rows.length ? t('spells.editor.addList') : t('spells.editor.firstList')">
      <ContentReferenceInput
        id="spell-list-new"
        :model-value="null"
        :campaign-id="campaignId"
        :types="['SPELL_LIST']"
        icon="nav-zauber"
        :hint="t('spells.editor.listSearch')"
        :exclude="rows"
        @update:model-value="$event && (form.spellListIds = [...form.spellListIds, $event])"
      />
    </FormField>
    <p
      v-if="entryOf.length"
      class="meta"
    >
      {{ t("spells.editor.listsByEntry", { lists: entryOf.join(", ") }) }}
    </p>
  </div>
</template>

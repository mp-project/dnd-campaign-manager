<script setup lang="ts">
/**
 * The rulesets a piece of library content is for, as checkboxes (none: it fits every ruleset).
 * Shown only in the account's library; elsewhere the content uses its campaign's ruleset.
 */
import { useQuery } from "@tanstack/vue-query";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import { useAppI18n } from "@/core/i18n";

import { rulesetsQuery } from "../queries";

const model = defineModel<string[]>({ required: true });

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const rulesets = useQuery({ ...rulesetsQuery, enabled: inLibrary });

function toggle(id: string, on: boolean): void {
  const rest = model.value.filter((value) => value !== id);
  model.value = on ? [...rest, id].sort() : rest;
}
</script>

<template>
  <FormField
    v-if="inLibrary()"
    v-slot="f"
    :label="t('campaigns.library.rulesets')"
    name="rulesetIds"
    :hint="model.length ? t('campaigns.library.rulesetsHint') : t('campaigns.library.rulesetsNeutral')"
  >
    <div
      :id="f.id"
      role="group"
      :aria-describedby="f.describedby"
      class="flex flex-wrap gap-x-6 gap-y-2"
    >
      <CheckBox
        v-for="ruleset in rulesets.data.value?.data ?? []"
        :key="ruleset.id"
        :model-value="model.includes(ruleset.id)"
        :label="ruleset.name"
        @update:model-value="(on: boolean) => toggle(ruleset.id, on)"
      />
    </div>
  </FormField>
</template>

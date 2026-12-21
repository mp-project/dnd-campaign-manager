<script setup lang="ts">
/**
 * Chooses what an instance of a magic weapon or armor is made of: names the chosen item and offers
 * the items of the compendium its definition allows (the catalog's `baseFor`).
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import ReferenceField from "@/components/editor/ReferenceField.vue";
import { useReferences, warningOf } from "@/core/content/references";
import { useSettledTerm } from "@/core/search/settledTerm";

import { ITEM_CATEGORY_LOOK } from "../model";
import { baseItemsQuery } from "../queries";

const model = defineModel<string | null>({ required: true });
const props = defineProps<{
  id: string;
  campaignId: string;
  /** Asset of the magic item. */
  itemAssetId: string;
  hint?: string;
  invalid?: boolean;
}>();

const open = ref(false);
const term = ref("");
const search = useSettledTerm(term);
const references = useReferences(() => props.campaignId, () => (model.value ? [model.value] : []));
const options = useQuery(computed(() => baseItemsQuery(props.campaignId, props.itemAssetId, search.value)));

const state = computed(() => (model.value ? references.get(model.value) : undefined));
const reference = computed(() => {
  if (!model.value || state.value === undefined) return undefined;
  return state.value.available ? { name: state.value.name } : null;
});
const hits = computed(() =>
  (options.data.value ?? [])
    .filter((item) => item.assetId !== model.value)
    .map((item) => ({ id: item.assetId, name: item.name, detail: item.summary ?? "", icon: ITEM_CATEGORY_LOOK[item.category].icon })),
);
</script>

<template>
  <ReferenceField
    :id="id"
    v-model:open="open"
    v-model:term="term"
    :value="model"
    :reference="reference"
    :warning="warningOf(state)"
    icon="nav-gegenstaende"
    :hits="hits"
    :searching="options.isPending.value"
    :hint="hint"
    :invalid="invalid"
    @pick="model = $event.id"
    @clear="model = null"
  />
</template>

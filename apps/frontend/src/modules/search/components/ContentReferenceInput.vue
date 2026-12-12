<script setup lang="ts">
/**
 * `ReferenceField` over the campaign: names the chosen content as the viewer may see it now (with
 * the warning when it is archived, no longer released or gone) and searches content of `types` to
 * choose from, listed by name before anything is typed. Only active content can be chosen (with
 * `drafts`, drafts too, marked as such); one that became unavailable stays until somebody replaces
 * or removes it.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import type { IconName } from "@/components/base/iconNames";
import ReferenceField from "@/components/editor/ReferenceField.vue";
import { useReferenceSearch, useReferences, warningOf } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import type { SearchAssetType } from "@/core/search/useSearch";

const model = defineModel<string | null>({ required: true });
const props = defineProps<{
  id: string;
  campaignId: string;
  types: readonly SearchAssetType[];
  icon: IconName;
  hint?: string;
  invalid?: boolean;
  /** Ids that may not be chosen here (the content itself, one chosen beside it). */
  exclude?: readonly string[];
  /** Label of a button below the hits that offers to create new content instead (`create`, with the typed term). */
  createLabel?: string;
  /** Leaves out the field's own remove button, for rows that remove themselves beside it. */
  hideRemove?: boolean;
  /** Drafts may be chosen too (content planned ahead, like the storyline an end leads into). */
  drafts?: boolean;
}>();
const emit = defineEmits<{ create: [term: string] }>();
const { t } = useAppI18n();

const open = ref(false);
const references = useReferences(() => props.campaignId, () => (model.value ? [model.value] : []));
const search = useReferenceSearch(() => props.campaignId, props.types, () => !model.value || open.value);

const state = computed(() => (model.value ? references.get(model.value) : undefined));
const reference = computed(() => {
  if (!model.value || state.value === undefined) return undefined;
  return state.value.available ? { name: state.value.name, ...(state.value.summary ? { detail: state.value.summary } : {}) } : null;
});
const hits = computed(() =>
  search.hits.value
    .filter(
      (hit) =>
        (hit.status === "ACTIVE" || (props.drafts && hit.status === "DRAFT")) && hit.id !== model.value && !props.exclude?.includes(hit.id),
    )
    .map((hit) => ({
      id: hit.id,
      name: hit.name,
      detail: [
        hit.status === "DRAFT" ? t("common.status.DRAFT") : null,
        hit.summary ?? t(hit.scope === "SYSTEM" ? "common.reference.rulebook" : "common.reference.own"),
      ]
        .filter(Boolean)
        .join(" · "),
      icon: props.icon,
    })),
);
</script>

<template>
  <ReferenceField
    :id="id"
    v-model:open="open"
    v-model:term="search.term.value"
    :value="model"
    :reference="reference"
    :warning="warningOf(state)"
    :icon="icon"
    :hits="hits"
    :searching="search.searching.value"
    :hint="hint"
    :invalid="invalid"
    :hide-remove="hideRemove"
    @pick="model = $event.id"
    @clear="model = null"
  >
    <template
      v-if="createLabel"
      #create="{ term }"
    >
      <BaseButton
        variant="ghost"
        size="sm"
        icon="aktion-hinzufuegen"
        class="self-start"
        @click="emit('create', term)"
      >
        {{ createLabel }}
      </BaseButton>
    </template>
  </ReferenceField>
</template>

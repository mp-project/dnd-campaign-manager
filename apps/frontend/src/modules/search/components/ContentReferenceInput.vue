<script setup lang="ts">
/**
 * `ReferenceField` over the campaign: names the chosen content as the viewer may see it now (with
 * the warning when it is archived, no longer released or gone) and searches content of `types` to
 * choose from, listed by name before anything is typed. Only active content can be chosen (with
 * `drafts`, drafts too, marked as such); one that became unavailable stays until somebody replaces
 * or removes it. Content in another language than the one shown is left out
 * (`ContentLanguageSwitch` below the hits), or than `language` where the field asks for one.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import type { IconName } from "@/components/base/iconNames";
import ContentLanguageSwitch from "@/modules/campaign-settings/components/ContentLanguageSwitch.vue";
import ReferenceField from "@/components/editor/ReferenceField.vue";
import { useReferenceSearch, useReferences, warningOf } from "@/core/content/references";
import type { ContentLanguage } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";
import type { SearchAssetType } from "@/core/search/useSearch";
import { useContentLanguage } from "@/modules/campaign-settings/contentLanguage";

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
  /** Searches only in this language (and what states none), whatever the person's lists show. */
  language?: ContentLanguage;
}>();
const emit = defineEmits<{ create: [term: string] }>();
const { t } = useAppI18n();

const open = ref(false);
const references = useReferences(() => props.campaignId, () => (model.value ? [model.value] : []));
const shown = useContentLanguage(() => props.campaignId);
const search = useReferenceSearch(() => props.campaignId, props.types, () => shown.ready.value && (!model.value || open.value), () => props.language ?? shown.language.value);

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
        hit.summary,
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
      v-if="createLabel || (!language && shown.switchable.value)"
      #create="{ term }"
    >
      <ContentLanguageSwitch
        v-if="!language"
        :campaign-id="campaignId"
        size="sm"
        class="self-start"
      />
      <BaseButton
        v-if="createLabel"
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

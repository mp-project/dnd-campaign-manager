<script setup lang="ts">
/**
 * The campaign's content a package can hold, listed by name to tick off: a kind (or every kind) and
 * a search narrow it, fifty at a time. Drafts are offered and marked, archived content isn't.
 */
import { computed, ref } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";
import { type SearchAssetType, useSearch } from "@/core/search/useSearch";

const chosen = defineModel<string[]>({ required: true });
const props = defineProps<{ campaignId: string; types: readonly SearchAssetType[]; invalid?: boolean }>();

const LIMIT = 50;

const { t } = useAppI18n();
const kinds = useSearchContentKinds();
const offered = computed(() =>
  props.types.flatMap((assetType) => {
    const kind = kinds.find((entry) => entry.assetType === assetType && entry.facet === undefined);
    return kind ? [kind] : [];
  }),
);
const kindOptions = computed(() => [
  { value: "", label: t("marketplace.publish.picker.allKinds") },
  ...offered.value.map((kind) => ({ value: kind.assetType, label: t(kind.label) })),
]);

const term = ref("");
const kind = ref<SearchAssetType | "">("");
const search = useSearch({
  campaignId: () => props.campaignId,
  term,
  types: () => (kind.value ? [kind.value] : props.types),
  listEmpty: true,
  limit: LIMIT,
});
const hits = computed(() => search.hits.value.filter((hit) => hit.status !== "ARCHIVED" && hit.scope === "CAMPAIGN"));

function toggle(assetId: string, on: boolean): void {
  chosen.value = on ? [...chosen.value.filter((id) => id !== assetId), assetId] : chosen.value.filter((id) => id !== assetId);
}

function describe(hit: (typeof hits.value)[number]): string {
  const found = kindOfHit(kinds, hit);
  return [found ? t(found.label) : null, hit.status === "DRAFT" ? t("common.status.DRAFT") : null, hit.summary].filter(Boolean).join(" · ");
}
</script>

<template>
  <div class="@container grid gap-3">
    <div class="grid gap-3 @lg:grid-cols-[1fr_14rem]">
      <FormField
        v-slot="field"
        :label="t('marketplace.publish.picker.search')"
      >
        <TextInput
          :id="field.id"
          v-model="term"
          type="search"
          icon="aktion-suchen"
          :placeholder="t('marketplace.publish.picker.searchPlaceholder')"
          :aria-describedby="field.describedby"
        />
      </FormField>
      <FormField
        v-slot="field"
        :label="t('marketplace.publish.picker.kind')"
      >
        <SelectInput
          :id="field.id"
          v-model="kind"
          :options="kindOptions"
        />
      </FormField>
    </div>

    <InfoNote
      v-if="search.error.value"
      tone="danger"
    >
      {{ t(errorMessageKey(search.error.value)) }}
    </InfoNote>
    <SkeletonSwitch
      v-else
      :loading="search.pending.value && hits.length === 0"
    >
      <template #skeleton>
        <div class="grid gap-2">
          <Skeleton
            v-for="index in 4"
            :key="index"
            shape="text"
          />
        </div>
      </template>
      <ul
        v-if="hits.length"
        class="card max-h-96 divide-y divide-line overflow-y-auto px-3"
        :class="invalid && 'border-danger'"
        :aria-label="t('marketplace.publish.picker.list')"
      >
        <li
          v-for="hit in hits"
          :key="hit.id"
          class="flex items-start gap-2"
        >
          <Icon
            :name="kindOfHit(kinds, hit)?.icon ?? 'nav-kompendium'"
            :size="20"
            class="mt-2.5 shrink-0 text-ink-2"
          />
          <CheckBox
            class="min-w-0 flex-1"
            :model-value="chosen.includes(hit.id)"
            :label="hit.name"
            :description="describe(hit)"
            @update:model-value="(on: boolean) => toggle(hit.id, on)"
          />
        </li>
      </ul>
      <EmptyState
        v-else
        compact
        icon="aktion-suchen"
        :text="t('marketplace.publish.picker.empty')"
      />
      <p
        v-if="hits.length >= LIMIT"
        class="meta mt-2"
      >
        {{ t("marketplace.publish.picker.more", { count: LIMIT }) }}
      </p>
    </SkeletonSwitch>
  </div>
</template>

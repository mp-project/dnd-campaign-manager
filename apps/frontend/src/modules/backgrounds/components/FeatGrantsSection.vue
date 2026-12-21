<script setup lang="ts">
/**
 * The feats a background grants: a named feat, or one the player picks from categories (optionally
 * only among named feats). From 2024 on a background grants origin feats only, so only that
 * category is offered; before, the categories of the campaign's ruleset.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { BackgroundErrors, BackgroundForm } from "../backgroundEditing";
import { blankFeatGrant, EDITION_2024, type FeatCategory, type FeatGrantRow, SELECTION_MODES } from "../backgroundParts";

const form = defineModel<BackgroundForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: BackgroundErrors;
  partErrors: Record<string, string>;
  edition: number | null;
  /** The feat categories of the campaign's ruleset. */
  categories: readonly FeatCategory[];
}>();

const { t } = useAppI18n();
const error = (path: string) => props.partErrors[path] ?? "";
// i18n-dynamic: backgrounds.editor.featModes.*, feats.categories.*
const modeOptions = SELECTION_MODES.map((value) => ({ value, label: t(`backgrounds.editor.featModes.${value}`) }));
/** The categories a choice may offer; stored other ones stay shown so they can be unticked. */
const offered = computed<FeatCategory[]>(() =>
  props.edition !== null && props.edition >= EDITION_2024 ? ["ORIGIN"] : [...props.categories],
);
const categoriesOf = (row: FeatGrantRow) => [...new Set([...offered.value, ...row.categories])];
const grantKeys = computed(() => [...form.value.proficiencyGrants, ...form.value.featGrants, ...form.value.featureGrants]);

function toggle(row: FeatGrantRow, category: FeatCategory, on: boolean): void {
  row.categories = on ? [...row.categories, category] : row.categories.filter((entry) => entry !== category);
}

/** The feats other rows grant by name, so the same one isn't picked twice. */
const otherFeats = (index: number) =>
  form.value.featGrants.flatMap((row, at) => (at !== index && row.featAssetId ? [row.featAssetId] : []));
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="meta">
      {{ edition !== null && edition >= EDITION_2024 ? t("backgrounds.editor.featHint2024") : t("backgrounds.editor.featHint") }}
    </p>
    <p
      v-if="errors.featGrants && !Object.keys(partErrors).some((path) => path.startsWith('featGrants.'))"
      class="text-danger"
    >
      {{ errors.featGrants }}
    </p>
    <p
      v-if="!form.featGrants.length"
      class="text-ink-2"
    >
      {{ t("backgrounds.editor.noFeats") }}
    </p>
    <fieldset
      v-for="(row, index) in form.featGrants"
      :key="row.key"
      class="card-sunk flex flex-col gap-4 p-4"
    >
      <legend class="sr-only">
        {{ t("backgrounds.editor.featN", { n: index + 1 }) }}
      </legend>
      <div class="flex items-start gap-3">
        <FormField
          :label="t('backgrounds.editor.featMode')"
          class="min-w-0 flex-1"
        >
          <SegmentedControl
            v-model="row.selectionMode"
            :options="modeOptions"
            :label="t('backgrounds.editor.featMode')"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="mt-7"
          :label="t('backgrounds.editor.removeFeat', { n: index + 1 })"
          @click="form.featGrants.splice(index, 1)"
        />
      </div>
      <FormField
        v-if="row.selectionMode === 'FIXED'"
        v-slot="f"
        :label="t('backgrounds.editor.feat')"
        required
        :error="error(`featGrants.${index}.featAssetId`)"
      >
        <ContentReferenceInput
          :id="f.id"
          v-model="row.featAssetId"
          :campaign-id="campaignId"
          :types="['FEAT']"
          icon="nav-talente"
          :invalid="f.invalid"
          :exclude="otherFeats(index)"
        />
      </FormField>
      <template v-else>
        <fieldset class="flex flex-col">
          <legend class="text-sm font-semibold text-ink">
            {{ t("backgrounds.editor.featCategories") }}
          </legend>
          <p
            v-if="error(`featGrants.${index}.categories`)"
            class="text-danger"
          >
            {{ error(`featGrants.${index}.categories`) }}
          </p>
          <div class="grid gap-x-4 md:grid-cols-2">
            <CheckBox
              v-for="category in categoriesOf(row)"
              :key="category"
              :model-value="row.categories.includes(category)"
              :label="t(`feats.categories.${category}`)"
              @update:model-value="toggle(row, category, $event as boolean)"
            />
          </div>
        </fieldset>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-sm font-semibold text-ink">
            {{ t("backgrounds.editor.featLimit") }}
          </legend>
          <p class="meta">
            {{ t("backgrounds.editor.featLimitHint") }}
          </p>
          <p
            v-if="error(`featGrants.${index}.featAssetIds`)"
            class="text-danger"
          >
            {{ error(`featGrants.${index}.featAssetIds`) }}
          </p>
          <div
            v-for="(_, featIndex) in row.featAssetIds"
            :key="featIndex"
            class="flex items-start gap-2"
          >
            <FormField
              v-slot="f"
              :label="t('backgrounds.editor.optionN', { n: featIndex + 1 })"
              :error="error(`featGrants.${index}.featAssetIds.${featIndex}`)"
              class="min-w-0 flex-1"
            >
              <ContentReferenceInput
                :id="f.id"
                hide-remove
                :model-value="row.featAssetIds[featIndex] ?? null"
                :campaign-id="campaignId"
                :types="['FEAT']"
                icon="nav-talente"
                :exclude="row.featAssetIds.filter((id, at): id is string => !!id && at !== featIndex)"
                @update:model-value="row.featAssetIds[featIndex] = $event"
              />
            </FormField>
            <IconButton
              icon="aktion-loeschen"
              size="sm"
              class="mt-7"
              :label="t('backgrounds.editor.removeOption', { n: featIndex + 1 })"
              @click="row.featAssetIds.splice(featIndex, 1)"
            />
          </div>
          <div>
            <BaseButton
              icon="aktion-hinzufuegen"
              size="sm"
              :disabled="row.featAssetIds.length >= 50"
              @click="row.featAssetIds.push(null)"
            >
              {{ t("backgrounds.editor.addFeatOption") }}
            </BaseButton>
          </div>
        </fieldset>
      </template>
    </fieldset>
    <div>
      <BaseButton
        icon="aktion-hinzufuegen"
        :disabled="form.featGrants.length >= 5"
        @click="form.featGrants = [...form.featGrants, blankFeatGrant(grantKeys, offered)]"
      >
        {{ t("backgrounds.editor.addFeat") }}
      </BaseButton>
    </div>
  </div>
</template>

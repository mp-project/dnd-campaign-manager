<script setup lang="ts">
/**
 * What a magic item can be made of, for the editor: switched on, every piece chooses its base when
 * it is handed out. Kind, categories and combat types narrow the choice (none ticked: all), named
 * items limit it to exactly these.
 */
import { computed, useId } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useContentReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { BaseItemChoice } from "../api";
import { ARMOR_CATEGORIES, BASE_ITEM_CATEGORIES, COMBAT_TYPES, WEAPON_CATEGORIES } from "../model";

const model = defineModel<BaseItemChoice | null>({ required: true });
const props = defineProps<{ campaignId: string; error?: string }>();
const { t } = useAppI18n();
const headingId = useId();

const blank = (category: BaseItemChoice["category"]): BaseItemChoice => ({
  category,
  weaponCategories: [],
  combatTypes: [],
  armorCategories: [],
  itemAssetIds: [],
});
const enabled = computed({
  get: () => model.value !== null,
  set: (on) => (model.value = on ? blank("WEAPON") : null),
});
const category = computed({
  get: () => model.value?.category ?? "WEAPON",
  set: (value) => (model.value = blank(value)),
});

type ListKey = "weaponCategories" | "combatTypes" | "armorCategories" | "itemAssetIds";
function toggle(key: ListKey, value: string, on: boolean): void {
  if (!model.value) return;
  const rest = (model.value[key] as string[]).filter((entry) => entry !== value);
  model.value = { ...model.value, [key]: on ? [...rest, value] : rest };
}

// i18n-dynamic: items.categories.*, items.weaponCategories.*, items.combatTypes.*, items.armorCategories.*
const categoryOptions = computed(() => BASE_ITEM_CATEGORIES.map((value) => ({ value, label: t(`items.categories.${value}`) })));
const groups = computed<{ key: ListKey; options: { value: string; label: string }[] }[]>(() =>
  category.value === "WEAPON"
    ? [
        { key: "weaponCategories", options: WEAPON_CATEGORIES.map((value) => ({ value, label: t(`items.weaponCategories.${value}`) })) },
        { key: "combatTypes", options: COMBAT_TYPES.map((value) => ({ value, label: t(`items.combatTypes.${value}`) })) },
      ]
    : [{ key: "armorCategories", options: ARMOR_CATEGORIES.map((value) => ({ value, label: t(`items.armorCategories.${value}`) })) }],
);

const references = useContentReferences(() => props.campaignId, () => model.value?.itemAssetIds ?? []);
const adding = computed({ get: () => null, set: (id: string | null) => id && toggle("itemAssetIds", id, true) });
</script>

<template>
  <div class="flex flex-col gap-4 border-t border-line pt-4">
    <ToggleSwitch
      v-model="enabled"
      :label="t('items.editor.base.toggle')"
      :description="t('items.editor.base.hint')"
    />
    <template v-if="model">
      <FormField :label="t('items.editor.base.kind')">
        <SegmentedControl
          v-model="category"
          :options="categoryOptions"
          :label="t('items.editor.base.kind')"
        />
      </FormField>
      <div
        role="group"
        :aria-labelledby="`${headingId}-limits`"
        class="flex flex-col gap-2"
      >
        <p
          :id="`${headingId}-limits`"
          class="text-ink-2 text-[0.875rem]"
        >
          {{ t("items.editor.base.limits") }}
        </p>
        <div
          v-for="group in groups"
          :key="group.key"
          class="flex flex-wrap gap-x-6 gap-y-2"
        >
          <CheckBox
            v-for="option in group.options"
            :key="option.value"
            :model-value="(model[group.key] as string[]).includes(option.value)"
            :label="option.label"
            @update:model-value="toggle(group.key, option.value, $event)"
          />
        </div>
      </div>
      <FormField
        v-slot="f"
        :label="t('items.editor.base.items')"
        name="baseItem"
        :hint="t('items.editor.base.itemsHint')"
        :error="error"
      >
        <ul
          v-if="model.itemAssetIds.length"
          class="mb-2 flex flex-wrap gap-2"
        >
          <li
            v-for="id in model.itemAssetIds"
            :key="id"
            class="flex items-center gap-1 rounded-control border border-line bg-parchment-card py-1 pr-1 pl-3"
          >
            {{ references.nameOf(id) }}
            <IconButton
              icon="aktion-schliessen"
              size="sm"
              :label="t('items.editor.base.removeItem', { name: references.nameOf(id) })"
              @click="toggle('itemAssetIds', id, false)"
            />
          </li>
        </ul>
        <ContentReferenceInput
          :id="f.id"
          :key="model.itemAssetIds.length"
          v-model="adding"
          :campaign-id="campaignId"
          :types="['ITEM']"
          icon="nav-gegenstaende"
          :invalid="f.invalid"
          :exclude="model.itemAssetIds"
        />
      </FormField>
    </template>
  </div>
</template>

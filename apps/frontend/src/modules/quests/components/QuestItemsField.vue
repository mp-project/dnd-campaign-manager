<script setup lang="ts">
/** Items of the compendium the quest is about, each with its role (needed, found, handed in). */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import { freeKey } from "@/core/ui/formRows";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { QUEST_ITEM_ROLES } from "../model";
import type { QuestForm } from "../questEditing";

const form = defineModel<QuestForm>("form", { required: true });
const props = defineProps<{ campaignId: string; errors: Record<string, string> }>();

// i18n-dynamic: quests.itemRoles.*
const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";
const roleOptions = computed(() => QUEST_ITEM_ROLES.map((value) => ({ value, label: t(`quests.itemRoles.${value}`) })));

function add(): void {
  form.value.items = [...form.value.items, { key: freeKey("i", form.value.items), itemAssetId: null, role: "NEEDED" }];
}
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend class="sr-only">
      {{ t("quests.editor.sections.items") }}
    </legend>
    <p class="meta">
      {{ t("quests.editor.itemsHint") }}
    </p>
    <p
      v-if="error('items')"
      class="text-danger"
      role="alert"
    >
      {{ error("items") }}
    </p>
    <p
      v-if="!form.items.length"
      class="text-ink-2"
    >
      {{ t("quests.editor.noItems") }}
    </p>
    <div
      v-for="(row, index) in form.items"
      :key="row.key"
      class="card-sunk grid gap-3 p-3 md:grid-cols-[minmax(0,1fr)_12rem_auto] md:items-start"
    >
      <FormField
        :label="t('quests.editor.item')"
        name="items"
        required
        :error="error(`items.${row.key}.item`)"
        class="min-w-0"
      >
        <ContentReferenceInput
          :id="`item-${row.key}`"
          v-model="row.itemAssetId"
          hide-remove
          :campaign-id="campaignId"
          :types="['ITEM']"
          icon="nav-gegenstaende"
          :invalid="!!error(`items.${row.key}.item`)"
          :exclude="form.items.flatMap((other) => (other.key !== row.key && other.itemAssetId ? [other.itemAssetId] : []))"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('quests.editor.itemRole')"
      >
        <SelectInput
          :id="f.id"
          v-model="row.role"
          :options="roleOptions"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <IconButton
        icon="aktion-loeschen"
        size="sm"
        class="md:mt-7"
        :label="t('quests.editor.removeItem', { n: index + 1 })"
        @click="form.items = form.items.filter((entry) => entry.key !== row.key)"
      />
    </div>
    <BaseButton
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="add"
    >
      {{ t("quests.editor.addItem") }}
    </BaseButton>
  </fieldset>
</template>

<script setup lang="ts">
/**
 * A monster's loot in its editor: items of the compendium the campaign may use, each with a
 * quantity (a number or dice) and the chance that the monster carries it, and coins per currency
 * as dice. Rolled once an instance is defeated (later, with the game table).
 */
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CURRENCIES } from "@/core/rules/vocabulary";
import { freeKey } from "@/core/ui/formRows";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { MonsterForm } from "../monsterEditing";

const form = defineModel<MonsterForm>("form", { required: true });
const props = defineProps<{ campaignId: string; errors: Record<string, string> }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const error = (path: string) => props.errors[path] ?? "";

function add(): void {
  form.value.loot.items = [...form.value.loot.items, { key: freeKey("loot", form.value.loot.items), itemAssetId: null, quantity: "1", chance: "100" }];
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("monsters.editor.lootItems") }}
      </legend>
      <p class="meta">
        {{ t("monsters.editor.lootItemsHint") }}
      </p>
      <p
        v-if="error('loot.items')"
        class="text-danger"
        role="alert"
      >
        {{ error("loot.items") }}
      </p>
      <p
        v-if="!form.loot.items.length"
        class="text-ink-2"
      >
        {{ t("monsters.editor.noLoot") }}
      </p>
      <div
        v-for="(row, index) in form.loot.items"
        :key="row.key"
        class="card-sunk flex flex-col gap-3 p-3"
      >
        <div class="flex items-start gap-3">
          <FormField
            :label="t('monsters.editor.lootItem')"
            name="loot"
            required
            :error="error(`loot.${row.key}.item`)"
            class="min-w-0 flex-1"
          >
            <ContentReferenceInput
              :id="`loot-${row.key}`"
              v-model="row.itemAssetId"
              hide-remove
              :campaign-id="campaignId"
              :types="['ITEM']"
              icon="nav-gegenstaende"
              :hint="t('monsters.editor.lootItemSearch')"
              :invalid="!!error(`loot.${row.key}.item`)"
              :exclude="form.loot.items.flatMap((other) => (other.key !== row.key && other.itemAssetId ? [other.itemAssetId] : []))"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('monsters.editor.removeLoot', { n: index + 1 })"
            @click="form.loot.items = form.loot.items.filter((entry) => entry.key !== row.key)"
          />
        </div>
        <div class="grid gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('monsters.editor.quantity')"
            :hint="t('monsters.editor.quantityHint')"
            :error="error(`loot.${row.key}.quantity`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.quantity"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('monsters.editor.chance')"
            :hint="t('monsters.editor.chanceHint')"
            :error="error(`loot.${row.key}.chance`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.chance"
              inputmode="numeric"
              unit="%"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
      </div>
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        class="self-start"
        @click="add"
      >
        {{ t("monsters.editor.addLoot") }}
      </BaseButton>
    </fieldset>

    <fieldset class="flex flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("monsters.editor.coins") }}
      </legend>
      <p class="meta">
        {{ t("monsters.editor.coinsHint") }}
      </p>
      <div class="grid gap-4 md:grid-cols-3">
        <FormField
          v-for="currency in CURRENCIES"
          :key="currency"
          v-slot="f"
          :label="rules.currency(currency)"
          name="loot"
          :error="error(`loot.coins.${currency}`)"
        >
          <TextInput
            :id="f.id"
            v-model="form.loot.coins[currency]"
            :placeholder="t('monsters.editor.coinsPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
    </fieldset>
  </div>
</template>

<script setup lang="ts">
/**
 * The wizard's step "Ausrüstung" (only for a new character): which starting equipment option of
 * its starting class and of its background it takes, one alternative of each group ("oder"), and
 * the items an option lets choose. The server checks the answer when the character is created
 * (what fits a choice, what the campaign may use) and creates the items in the inventory; coins
 * go into the purse. Without an answer the character starts with nothing.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import { useReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useBackgroundFormat } from "@/modules/backgrounds/format";
import { useClassFormat } from "@/modules/classes/format";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { startingBackgroundQuery, startingClassQuery } from "../queries";

export type StartingChoice = {
  class: { optionCode: string; alternatives: Record<string, number>; picks: Record<string, string[]> } | null;
  background: { optionCode: string; itemChoices: Record<string, string> } | null;
};

const props = defineProps<{ campaignId: string; classAssetId: string | null; backgroundAssetId: string | null }>();
const model = defineModel<StartingChoice>({ required: true });

const { t } = useAppI18n();
const { number } = useFormat();
const classFormat = useClassFormat();
const backgroundFormat = useBackgroundFormat();

const startingClass = useQuery(
  computed(() => ({ ...startingClassQuery(props.campaignId, props.classAssetId ?? ""), enabled: !!props.classAssetId })),
);
const background = useQuery(
  computed(() => ({ ...startingBackgroundQuery(props.campaignId, props.backgroundAssetId ?? ""), enabled: !!props.backgroundAssetId })),
);
const classOptions = computed(() => startingClass.data.value?.startingEquipment ?? []);
const backgroundOptions = computed(() => background.data.value?.equipmentOptions ?? []);

const itemIds = computed(() => [
  ...classOptions.value.flatMap((option) => option.entries.flatMap((entry) => (entry.itemAssetId ? [entry.itemAssetId] : []))),
  ...backgroundOptions.value.flatMap((option) =>
    option.entries.flatMap((entry) => [...(entry.itemAssetId ? [entry.itemAssetId] : []), ...(entry.choiceFilter?.itemAssetIds ?? [])]),
  ),
]);
const names = useReferences(() => props.campaignId, itemIds);
const nameOf = (id: string | null) => {
  const state = id ? names.get(id) : undefined;
  return state?.available ? state.name : t("common.reference.unknown");
};

// The class --------------------------------------------------------------------------------------
type ClassOption = (typeof classOptions.value)[number];
type ClassEntry = ClassOption["entries"][number];

const classCode = computed({
  get: () => model.value.class?.optionCode ?? "",
  set: (code) => (model.value = { ...model.value, class: code ? { optionCode: code, alternatives: {}, picks: {} } : null }),
});
const chosenClassOption = computed(() => classOptions.value.find((option) => option.code === classCode.value) ?? null);

const entryText = (entry: ClassEntry) =>
  entry.entryType === "FIXED_ITEM"
    ? t("classes.equipment.item", { count: number(entry.quantity), name: nameOf(entry.itemAssetId) })
    : t("characters.equipment.pickCount", entry.choiceCount ?? 1, { count: number(entry.choiceCount ?? 1) });

/** Groups of alternatives of the chosen option (a group of one entry is no choice). */
const groups = computed(() => {
  const found = new Map<string, { index: number; entry: ClassEntry }[]>();
  chosenClassOption.value?.entries.forEach((entry, index) => {
    if (entry.choiceGroup) found.set(entry.choiceGroup, [...(found.get(entry.choiceGroup) ?? []), { index, entry }]);
  });
  return [...found].filter(([, members]) => members.length > 1).map(([group, members]) => ({ group, members }));
});

const alternativeOf = (group: string) => {
  const taken = model.value.class?.alternatives[group];
  return taken === undefined ? "" : String(taken);
};
function setAlternative(group: string, value: string): void {
  const current = model.value.class;
  if (!current) return;
  const alternatives = { ...current.alternatives };
  if (value === "") delete alternatives[group];
  else alternatives[group] = Number(value);
  // Picks of an alternative no longer taken go.
  const picks = Object.fromEntries(Object.entries(current.picks).filter(([index]) => taken(Number(index), alternatives)));
  model.value = { ...model.value, class: { ...current, alternatives, picks } };
}

function taken(index: number, alternatives: Record<string, number>): boolean {
  const entry = chosenClassOption.value?.entries[index];
  if (!entry?.choiceGroup) return true;
  const group = groups.value.find((row) => row.group === entry.choiceGroup);
  return !group || alternatives[entry.choiceGroup] === index;
}

/** The choice entries of the chosen option that are taken, each with as many fields as it lets choose. */
const pickEntries = computed(() =>
  (chosenClassOption.value?.entries ?? []).flatMap((entry, index) =>
    entry.entryType !== "FIXED_ITEM" && taken(index, model.value.class?.alternatives ?? {}) ? [{ index, entry }] : [],
  ),
);
const pickOf = (index: number, slot: number) => model.value.class?.picks[String(index)]?.[slot] ?? null;
function setPick(index: number, slot: number, count: number, itemAssetId: string | null): void {
  const current = model.value.class;
  if (!current) return;
  const row = Array.from({ length: count }, (_, at) => current.picks[String(index)]?.[at] ?? "");
  row[slot] = itemAssetId ?? "";
  const picks = { ...current.picks, [String(index)]: row };
  model.value = { ...model.value, class: { ...current, picks } };
}

// The background ---------------------------------------------------------------------------------
type BackgroundOption = (typeof backgroundOptions.value)[number];

const backgroundCode = computed({
  get: () => model.value.background?.optionCode ?? "",
  set: (code) => (model.value = { ...model.value, background: code ? { optionCode: code, itemChoices: {} } : null }),
});
const chosenBackgroundOption = computed((): BackgroundOption | null =>
  backgroundOptions.value.find((option) => option.code === backgroundCode.value) ?? null,
);
const backgroundChoices = computed(() => (chosenBackgroundOption.value?.entries ?? []).filter((entry) => !entry.itemAssetId));
const itemChoiceOf = (key: string) => model.value.background?.itemChoices[key] ?? null;
function setItemChoice(key: string, itemAssetId: string | null): void {
  const current = model.value.background;
  if (!current) return;
  const itemChoices = { ...current.itemChoices };
  if (itemAssetId) itemChoices[key] = itemAssetId;
  else delete itemChoices[key];
  model.value = { ...model.value, background: { ...current, itemChoices } };
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <EmptyState
      v-if="!classOptions.length && !backgroundOptions.length"
      compact
      icon="orig-gegenstand-truhe"
      :text="t('characters.equipment.none')"
    />

    <section
      v-if="classOptions.length"
      class="flex flex-col gap-3"
    >
      <h3 class="font-semibold">
        {{ t("characters.equipment.ofClass", { name: startingClass.data.value?.name ?? "" }) }}
      </h3>
      <div
        role="radiogroup"
        :aria-label="t('characters.equipment.ofClass', { name: startingClass.data.value?.name ?? '' })"
        class="flex flex-col gap-2"
      >
        <RadioCard
          v-for="option in classOptions"
          :key="option.code"
          v-model="classCode"
          :value="option.code"
          name="class-equipment"
          :label="option.name"
          :description="classFormat.equipment(option, nameOf)"
        />
        <RadioCard
          v-model="classCode"
          value=""
          name="class-equipment"
          :label="t('characters.equipment.nothing')"
        />
      </div>
      <FormField
        v-for="group in groups"
        :key="group.group"
        :label="t('characters.equipment.alternative')"
      >
        <template #default="{ id }">
          <SelectInput
            :id="id"
            :model-value="alternativeOf(group.group)"
            :options="group.members.map((member) => ({ value: String(member.index), label: entryText(member.entry) }))"
            :placeholder="t('characters.equipment.chooseAlternative')"
            @update:model-value="setAlternative(group.group, String($event))"
          />
        </template>
      </FormField>
      <template
        v-for="{ index, entry } in pickEntries"
        :key="index"
      >
        <FormField
          v-for="slot in entry.choiceCount ?? 1"
          :key="`${index}:${slot}`"
          v-slot="f"
          :label="entryText(entry)"
          :hint="slot === 1 ? classFormat.equipment({ ...chosenClassOption!, currencyAmount: null, currencyCode: null, entries: [entry] }, nameOf) : undefined"
        >
          <ContentReferenceInput
            :id="f.id"
            :model-value="pickOf(index, slot - 1)"
            :campaign-id="campaignId"
            :types="['ITEM']"
            icon="nav-gegenstaende"
            @update:model-value="setPick(index, slot - 1, entry.choiceCount ?? 1, $event)"
          />
        </FormField>
      </template>
    </section>

    <section
      v-if="backgroundOptions.length"
      class="flex flex-col gap-3"
    >
      <h3 class="font-semibold">
        {{ t("characters.equipment.ofBackground", { name: background.data.value?.name ?? "" }) }}
      </h3>
      <div
        role="radiogroup"
        :aria-label="t('characters.equipment.ofBackground', { name: background.data.value?.name ?? '' })"
        class="flex flex-col gap-2"
      >
        <RadioCard
          v-for="option in backgroundOptions"
          :key="option.code"
          v-model="backgroundCode"
          :value="option.code"
          name="background-equipment"
          :label="option.name"
          :description="backgroundFormat.equipment(option, nameOf)"
        />
        <RadioCard
          v-model="backgroundCode"
          value=""
          name="background-equipment"
          :label="t('characters.equipment.nothing')"
        />
      </div>
      <FormField
        v-for="entry in backgroundChoices"
        :key="entry.key"
        v-slot="f"
        :label="t('characters.equipment.pickCount', entry.quantity, { count: number(entry.quantity) })"
        :hint="backgroundFormat.equipment({ ...chosenBackgroundOption!, currency: null, entries: [entry] }, nameOf)"
      >
        <SelectInput
          v-if="entry.choiceFilter?.itemAssetIds.length"
          :id="f.id"
          :model-value="itemChoiceOf(entry.key) ?? ''"
          :options="entry.choiceFilter.itemAssetIds.map((id) => ({ value: id, label: nameOf(id) }))"
          :placeholder="t('characters.equipment.chooseItem')"
          @update:model-value="setItemChoice(entry.key, String($event) || null)"
        />
        <ContentReferenceInput
          v-else
          :id="f.id"
          :model-value="itemChoiceOf(entry.key)"
          :campaign-id="campaignId"
          :types="['ITEM']"
          icon="nav-gegenstaende"
          @update:model-value="setItemChoice(entry.key, $event)"
        />
      </FormField>
    </section>
  </div>
</template>

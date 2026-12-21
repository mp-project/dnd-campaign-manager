<script setup lang="ts">
/**
 * One choice of a character's build, rendered from what the server describes (`POST
 * …/characters/preview`): options as boxes (one answer: a select), content of the compendium
 * through the search, or points to distribute for the background's ability increases. It knows no
 * rule; it emits the answers and the wizard writes them where the choice says.
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import type { SearchAssetType } from "@/core/search/useSearch";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { type Ability, LANGUAGES, SKILLS } from "@/core/rules/vocabulary";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { CharacterChoice } from "../api";
import { useChoiceText } from "../choiceText";

const props = defineProps<{
  choice: CharacterChoice;
  campaignId: string;
  /** The answers as edited (the preview's `selected` may lag behind quick changes). */
  selected: readonly string[];
  /** Points per ability, for `ABILITY_INCREASE`. */
  allocation?: Partial<Record<Ability, number>>;
  /** The source's name (species, class …), null while unknown. */
  sourceName: string | null;
  disabled?: boolean;
}>();
const emit = defineEmits<{ answer: [values: string[]]; allocate: [points: Partial<Record<Ability, number>>] }>();
const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const edition = useCampaignEdition();
const text = useChoiceText(() => props.campaignId, () => props.choice.options.flatMap((option) => (option.assetId ? [option.assetId] : [])));

/** A proficiency choice without own options offers any of its kind. */
const options = computed(() => {
  if (props.choice.options.length) return props.choice.options.map((option) => ({ value: option.value, label: text.optionLabel(props.choice, option) }));
  if (props.choice.assetTypes.length) return [];
  const any = props.choice.choiceType === "SKILL" ? SKILLS : props.choice.choiceType === "LANGUAGE" ? LANGUAGES : [];
  return any.map((value) => ({ value, label: text.optionLabel(props.choice, { value, label: null, assetId: null }) }));
});
/** A class offers only some of the skills, which looks like missing ones without a word about it. */
const classSkills = computed(
  () =>
    props.choice.source === "CLASS" &&
    props.choice.kind === "PROFICIENCY" &&
    props.choice.choiceType === "SKILL" &&
    options.value.length < SKILLS.length,
);
const distributed = computed(() => Object.values(props.allocation ?? {}).reduce((sum, value) => sum + (value ?? 0), 0));
const selected = computed(() => props.selected);
const open = computed(() =>
  props.choice.allocation ? distributed.value < props.choice.allocation.total : selected.value.length < props.choice.minimum,
);
const single = computed(() => props.choice.maximum === 1);
const full = computed(() => selected.value.length >= props.choice.maximum);

function toggle(value: string, on: boolean): void {
  const rest = selected.value.filter((entry) => entry !== value);
  emit("answer", on ? [...rest, value] : rest);
}

/** Compendium answers: one search field per answer still possible. */
const slots = computed(() => Math.max(1, Math.min(props.choice.maximum, selected.value.length + 1)));
function setSlot(index: number, value: string | null): void {
  const next = [...selected.value];
  if (value) next[index] = value;
  else next.splice(index, 1);
  emit("answer", next.filter(Boolean));
}

function setPoints(ability: Ability, points: number): void {
  emit("allocate", { ...props.allocation, [ability]: points });
}
</script>

<template>
  <fieldset class="card-sunk flex flex-col gap-3 p-4">
    <legend class="sr-only">
      {{ text.title(choice) }}
    </legend>
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="font-semibold">
          {{ text.title(choice) }}
        </p>
        <p class="meta">
          {{ text.context(choice, sourceName) }}
        </p>
      </div>
      <Badge
        v-if="open"
        tone="warn"
      >
        {{ t("characters.choices.open") }}
      </Badge>
      <Badge
        v-else
        tone="ok"
        icon="ui-check"
      >
        {{ t("characters.choices.done") }}
      </Badge>
    </div>

    <p
      v-if="classSkills"
      class="text-[0.875rem] text-ink-2"
    >
      {{ t("characters.choices.classSkillsHint", { species: glossary("species", edition) }) }}
    </p>

    <template v-if="choice.allocation">
      <p class="text-[0.875rem] text-ink-2">
        {{ t("characters.choices.allocation", { total: choice.allocation.total, max: choice.allocation.maximumPerAbility, done: distributed }) }}
      </p>
      <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
        <div
          v-for="option in choice.options"
          :key="option.value"
          class="flex flex-col gap-1"
        >
          <span
            aria-hidden="true"
            class="text-[0.875rem] font-semibold"
          >{{ text.optionLabel(choice, option) }}</span>
          <NumberStepper
            :label="text.optionLabel(choice, option)"
            :model-value="allocation?.[option.value as Ability] ?? 0"
            :min="0"
            :max="Math.min(choice.allocation.maximumPerAbility, (allocation?.[option.value as Ability] ?? 0) + choice.allocation.total - distributed)"
            :readonly="disabled"
            @update:model-value="setPoints(option.value as Ability, $event)"
          />
        </div>
      </div>
    </template>

    <FormField
      v-else-if="options.length && single"
      :label="t('characters.choices.pickOne')"
    >
      <template #default="{ id, describedby }">
        <SelectInput
          :id="id"
          :model-value="selected[0] ?? ''"
          :options="options"
          :placeholder="t('characters.choices.none')"
          :aria-describedby="describedby"
          :disabled="disabled"
          @update:model-value="emit('answer', $event ? [String($event)] : [])"
        />
      </template>
    </FormField>

    <div
      v-else-if="options.length"
      class="flex flex-col gap-2"
    >
      <p class="text-[0.875rem] text-ink-2">
        {{ text.count(choice) }}
      </p>
      <div class="grid gap-2 md:grid-cols-2">
        <CheckBox
          v-for="option in options"
          :key="option.value"
          :model-value="selected.includes(option.value)"
          :label="option.label"
          :disabled="disabled || (full && !selected.includes(option.value))"
          @update:model-value="toggle(option.value, $event)"
        />
      </div>
    </div>

    <div
      v-else-if="choice.assetTypes.length"
      class="flex flex-col gap-2"
    >
      <p class="text-[0.875rem] text-ink-2">
        {{ text.count(choice) }}
      </p>
      <ContentReferenceInput
        v-for="index in slots"
        :id="`${choice.id}-${index}`"
        :key="`${index}-${selected[index - 1] ?? ''}`"
        :model-value="selected[index - 1] ?? null"
        :campaign-id="campaignId"
        :types="choice.assetTypes as SearchAssetType[]"
        icon="aktion-suchen"
        :exclude="selected.filter((_, at) => at !== index - 1)"
        @update:model-value="setSlot(index - 1, $event)"
      />
    </div>

    <p
      v-else
      class="text-[0.875rem] text-ink-3"
    >
      {{ t("characters.choices.nothingOffered") }}
    </p>
  </fieldset>
</template>

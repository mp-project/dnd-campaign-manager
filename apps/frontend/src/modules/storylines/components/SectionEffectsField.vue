<script setup lang="ts">
/**
 * What should follow the scene, per outcome: a group for each outcome and one for every outcome
 * (an end has only "Am Ende"), each with its effects and "Folge hinzufügen". An effect sets or unsets
 * a story flag (a missing one is created right here), moves a quest to a state, changes the group's
 * reputation with a faction, person or place, or hands out an item; each with a note. Only
 * suggestions: the game master takes each over at the game table.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import type { SearchAssetType } from "@/core/search/useSearch";
import type { CampaignFlag } from "@/modules/campaign-state/api";
import FlagDialog from "@/modules/campaign-state/components/FlagDialog.vue";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { QUEST_STATES } from "../conditionEditing";
import { LIMITS } from "../editorShared";
import { blankEffect, EFFECT_TYPES, type EffectRow, type EffectType, type SectionForm } from "../sectionEditing";

const form = defineModel<SectionForm>("form", { required: true });
const props = defineProps<{ errors: Record<string, string>; campaignId: string }>();

const SUBJECT_TYPES: readonly SearchAssetType[] = ["FACTION", "NPC", "LOCATION"];

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";

const end = computed(() => form.value.kind === "END");
/** One group per outcome (in the scene's order), then every outcome; an end has only the latter. */
const groups = computed(() => {
  const own = end.value
    ? []
    : form.value.outcomes.map((outcome, index) => ({
      key: outcome.key,
      heading: t("storylines.effects.atOutcome", { outcome: outcome.label.trim() || t("storylines.editor.outcome", { n: index + 1 }) }),
    }));
  return [...own, { key: "", heading: end.value ? t("storylines.effects.atEnd") : t("storylines.effects.atEvery") }];
});
const rowsOf = (outcomeKey: string) => form.value.effects.filter((row) => (end.value ? true : row.outcomeKey === outcomeKey));
/** Effects at an outcome the scene no longer has (shown apart, to move or remove). */
const stray = computed(() => {
  if (end.value) return [];
  const keys = new Set(form.value.outcomes.map((outcome) => outcome.key));
  return form.value.effects.filter((row) => row.outcomeKey && !keys.has(row.outcomeKey));
});

// i18n-dynamic: storylines.effects.types.*
const typeOptions = computed(() => EFFECT_TYPES.map((type) => ({ value: type, label: t(`storylines.effects.types.${type}` as never) })));
const outcomeOptions = computed(() => [
  { value: "", label: t("storylines.effects.atEvery") },
  ...form.value.outcomes.map((outcome, index) => ({ value: outcome.key, label: outcome.label.trim() || t("storylines.editor.outcome", { n: index + 1 }) })),
]);
// i18n-dynamic: quests.states.*
const stateOptions = computed(() => QUEST_STATES.map((state) => ({ value: state, label: t(`quests.states.${state}`) })));
const setOptions = computed(() => [
  { value: "SET", label: t("storylines.effects.set") },
  { value: "UNSET", label: t("storylines.effects.unset") },
]);

const flagsQuery = useCampaignQuery(() => props.campaignId, campaignFlagsQuery);
const flagOptions = computed(() => [
  { value: "", label: t("storylines.conditionEditor.chooseFlag") },
  ...[...(flagsQuery.data.value ?? [])].sort((left, right) => left.name.localeCompare(right.name)).map((flag) => ({ value: flag.id, label: flag.name })),
]);

const full = computed(() => form.value.effects.length >= LIMITS.effects);
function add(outcomeKey: string): void {
  form.value.effects = [...form.value.effects, blankEffect(form.value.effects, "FLAG", outcomeKey)];
}
function remove(key: string): void {
  form.value.effects = form.value.effects.filter((row) => row.key !== key);
}
const numberOf = (row: EffectRow) => form.value.effects.indexOf(row) + 1;

/** A new flag is made for this effect and chosen in it at once. */
const flagFor = ref<EffectRow | null>(null);
const flagOpen = ref(false);
function createFlag(row: EffectRow): void {
  flagFor.value = row;
  flagOpen.value = true;
}
function flagCreated(flag: CampaignFlag): void {
  if (flagFor.value) flagFor.value.flagId = flag.id;
  flagFor.value = null;
}
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-4">
    <legend class="text-sm font-semibold text-ink">
      {{ t("storylines.effects.title") }}
    </legend>
    <p class="meta">
      {{ t("storylines.effects.hint") }}
    </p>
    <p
      v-if="error('effects')"
      class="text-danger"
      role="alert"
    >
      {{ error("effects") }}
    </p>

    <section
      v-for="group in [...groups, ...(stray.length ? [{ key: '#stray', heading: t('storylines.effects.stray') }] : [])]"
      :key="group.key"
      class="flex flex-col gap-3"
    >
      <h3 class="text-sm font-semibold text-earth">
        {{ group.heading }}
      </h3>
      <p
        v-if="group.key !== '#stray' && !rowsOf(group.key).length"
        class="text-sm text-ink-3"
      >
        {{ t("storylines.effects.none") }}
      </p>
      <div
        v-for="row in group.key === '#stray' ? stray : rowsOf(group.key)"
        :key="row.key"
        class="card-sunk @container flex flex-col gap-3 p-3"
      >
        <div class="flex items-start gap-2">
          <div class="grid min-w-0 flex-1 gap-4 @md:grid-cols-2">
            <FormField
              v-slot="f"
              :label="t('storylines.effects.effect', { n: numberOf(row) })"
            >
              <SelectInput
                :id="f.id"
                :model-value="row.type"
                :options="typeOptions"
                @update:model-value="row.type = ($event || 'FLAG') as EffectType"
              />
            </FormField>
            <FormField
              v-if="!end"
              v-slot="f"
              :label="t('storylines.effects.outcome')"
              :error="error(`effects.${row.key}.outcome`)"
            >
              <SelectInput
                :id="f.id"
                v-model="row.outcomeKey"
                :options="outcomeOptions"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('storylines.effects.remove', { n: numberOf(row) })"
            @click="remove(row.key)"
          />
        </div>

        <template v-if="row.type === 'FLAG'">
          <div class="flex flex-wrap items-end gap-3">
            <FormField
              v-slot="f"
              :label="t('storylines.conditionEditor.flag')"
              required
              :error="error(`effects.${row.key}.flag`)"
              class="min-w-0 flex-1"
            >
              <SelectInput
                :id="f.id"
                :model-value="row.flagId ?? ''"
                :options="flagOptions"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                @update:model-value="row.flagId = String($event ?? '') || null"
              />
            </FormField>
            <BaseButton
              icon="aktion-hinzufuegen"
              size="sm"
              :class="error(`effects.${row.key}.flag`) ? 'mb-7' : 'mb-1'"
              @click="createFlag(row)"
            >
              {{ t("storylines.conditionEditor.newFlag") }}
            </BaseButton>
          </div>
          <SegmentedControl
            :model-value="row.set ? 'SET' : 'UNSET'"
            :options="setOptions"
            :label="t('storylines.effects.flagAction')"
            class="self-start"
            @update:model-value="row.set = $event === 'SET'"
          />
        </template>

        <div
          v-else-if="row.type === 'QUEST_STATE'"
          class="grid gap-4 @md:grid-cols-[minmax(0,1fr)_auto]"
        >
          <FormField
            v-slot="f"
            :label="t('storylines.conditionEditor.quest')"
            required
            :error="error(`effects.${row.key}.quest`)"
          >
            <ContentReferenceInput
              :id="f.id"
              v-model="row.questAssetId"
              :campaign-id="campaignId"
              :types="['QUEST']"
              icon="nav-quests"
              :invalid="f.invalid"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('storylines.effects.state')"
          >
            <SelectInput
              :id="f.id"
              v-model="row.state"
              :options="stateOptions"
            />
          </FormField>
        </div>

        <div
          v-else-if="row.type === 'REPUTATION'"
          class="grid gap-4 @md:grid-cols-[minmax(0,1fr)_8rem]"
        >
          <FormField
            v-slot="f"
            :label="t('storylines.conditionEditor.subject')"
            required
            :error="error(`effects.${row.key}.subject`)"
          >
            <ContentReferenceInput
              :id="f.id"
              v-model="row.subjectAssetId"
              :campaign-id="campaignId"
              :types="SUBJECT_TYPES"
              icon="ui-scale"
              :invalid="f.invalid"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('storylines.effects.delta')"
            :hint="t('storylines.effects.deltaHint')"
            required
            :error="error(`effects.${row.key}.delta`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.delta"
              inputmode="text"
              placeholder="+5"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>

        <div
          v-else
          class="grid gap-4 @md:grid-cols-[minmax(0,1fr)_8rem]"
        >
          <FormField
            v-slot="f"
            :label="t('storylines.effects.item')"
            required
            :error="error(`effects.${row.key}.item`)"
          >
            <ContentReferenceInput
              :id="f.id"
              v-model="row.itemAssetId"
              :campaign-id="campaignId"
              :types="['ITEM']"
              icon="nav-gegenstaende"
              :invalid="f.invalid"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('storylines.effects.quantity')"
            required
            :error="error(`effects.${row.key}.quantity`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.quantity"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>

        <FormField
          v-slot="f"
          :label="t('storylines.effects.note')"
          :error="error(`effects.${row.key}.note`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.note"
            :placeholder="t('storylines.effects.notePlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <BaseButton
        v-if="group.key !== '#stray'"
        icon="aktion-hinzufuegen"
        size="sm"
        class="self-start"
        :disabled="full"
        :aria-label="t('storylines.effects.addTo', { group: group.heading })"
        @click="add(group.key)"
      >
        {{ t("storylines.effects.add") }}
      </BaseButton>
    </section>
    <FlagDialog
      v-model="flagOpen"
      :campaign-id="campaignId"
      :flag="null"
      @created="flagCreated"
    />
  </fieldset>
</template>

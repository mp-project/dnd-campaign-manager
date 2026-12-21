<script setup lang="ts">
/**
 * The opponents of an encounter and what its difficulty is computed for: monsters of the campaign
 * with their number (challenge and experience read from the campaign's monsters, the sum below),
 * the group (the campaign's, or one of its own) and a difficulty the game master sets instead of the
 * computed one. The difficulty itself is computed by the API and shown in the encounter's view.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { freeKey } from "@/core/ui/formRows";
import { settingsQuery } from "@/modules/campaign-settings/queries";
import { monstersQuery } from "@/modules/monsters/queries";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { EncounterForm } from "../encounterEditing";
import { useEncounterFormat } from "../format";
import { ENCOUNTER_DIFFICULTY_LEVELS } from "../model";

const form = defineModel<EncounterForm>("form", { required: true });
const props = defineProps<{ campaignId: string; errors: Record<string, string> }>();

const { t } = useAppI18n();
const encounterFormat = useEncounterFormat();
const error = (path: string) => props.errors[path] ?? "";

const monsters = useQuery(computed(() => monstersQuery(props.campaignId)));
const settings = useQuery(computed(() => settingsQuery(props.campaignId)));
const edition = useCampaignEdition();
/** The method of the campaign's edition, which names the difficulties ("Tödlich", "Über hoch"). */
const method = computed(() => (edition.value === "2024" ? "DMG_2024" : "DMG_2014"));

/** Challenge and experience of a chosen monster, as far as the campaign's monsters tell. */
function statsOf(assetId: string | null): { challenge: string; experience: number } | null {
  const monster = assetId ? monsters.data.value?.find((entry) => entry.assetId === assetId) : undefined;
  if (!monster || monster.view !== "FULL" || monster.challengeRating === null) return null;
  return { challenge: monster.challengeRating, experience: monster.experience };
}

/** The experience of every chosen monster times its number (unadjusted). */
const total = computed(() =>
  form.value.monsters.reduce((sum, row) => {
    const count = Number(row.count);
    const stats = statsOf(row.monsterAssetId);
    return stats && Number.isInteger(count) && count > 0 ? sum + stats.experience * count : sum;
  }, 0),
);

const campaignParty = computed(() => settings.data.value?.party ?? null);

// i18n-dynamic: encounters.difficulty.DMG_2014.*, encounters.difficulty.DMG_2024.*, encounters.editor.monstersTotal.*
const overrideOptions = computed(() => [
  { value: "" as const, label: t("encounters.editor.computedDifficulty") },
  ...ENCOUNTER_DIFFICULTY_LEVELS.map((value) => ({ value, label: encounterFormat.difficulty(method.value, value) })),
]);

function add(): void {
  form.value.monsters = [...form.value.monsters, { key: freeKey("m", form.value.monsters), monsterAssetId: null, count: "1" }];
}

function switchParty(own: boolean): void {
  form.value.ownParty = own;
  // A new own group starts from the campaign's.
  if (own && !form.value.partySize && !form.value.partyLevel && campaignParty.value) {
    form.value.partySize = String(campaignParty.value.size);
    form.value.partyLevel = String(campaignParty.value.level);
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <fieldset class="flex min-w-0 flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("encounters.editor.monsters") }}
      </legend>
      <p class="meta">
        {{ t("encounters.editor.monstersHint") }}
      </p>
      <p
        v-if="error('monsters')"
        class="text-danger"
        role="alert"
      >
        {{ error("monsters") }}
      </p>
      <p
        v-if="!form.monsters.length"
        class="text-ink-2"
      >
        {{ t("encounters.editor.noMonsters") }}
      </p>
      <div
        v-for="(row, index) in form.monsters"
        :key="row.key"
        class="card-sunk grid gap-3 p-3 md:grid-cols-[minmax(0,1fr)_6rem_auto] md:items-start"
      >
        <FormField
          :label="t('encounters.editor.monster')"
          name="monsters"
          required
          :error="error(`monsters.${row.key}.monster`)"
          class="min-w-0"
        >
          <ContentReferenceInput
            :id="`encounter-monster-${row.key}`"
            v-model="row.monsterAssetId"
            hide-remove
            :campaign-id="campaignId"
            :types="['MONSTER']"
            icon="nav-monster"
            :invalid="!!error(`monsters.${row.key}.monster`)"
            :exclude="form.monsters.flatMap((other) => (other.key !== row.key && other.monsterAssetId ? [other.monsterAssetId] : []))"
          />
          <p
            v-if="statsOf(row.monsterAssetId)"
            class="meta mt-1"
          >
            {{
              t("encounters.editor.monsterStats", {
                challenge: statsOf(row.monsterAssetId)?.challenge ?? "",
                experience: encounterFormat.experience(statsOf(row.monsterAssetId)?.experience ?? 0),
              })
            }}
          </p>
        </FormField>
        <FormField
          v-slot="f"
          :label="t('encounters.editor.count')"
          name="monsters"
          required
          :error="error(`monsters.${row.key}.count`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.count"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="md:mt-7"
          :label="t('encounters.editor.removeMonster', { n: index + 1 })"
          @click="form.monsters = form.monsters.filter((entry) => entry.key !== row.key)"
        />
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <BaseButton
          icon="aktion-hinzufuegen"
          size="sm"
          @click="add"
        >
          {{ t("encounters.editor.addMonster") }}
        </BaseButton>
        <p
          v-if="total > 0"
          class="meta"
        >
          {{ t(`encounters.editor.monstersTotal.${method}`, { experience: encounterFormat.experience(total) }) }}
        </p>
      </div>
    </fieldset>

    <fieldset class="flex min-w-0 flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("encounters.editor.party") }}
      </legend>
      <p class="meta">
        {{
          campaignParty
            ? t("encounters.editor.partyHint", { party: encounterFormat.party(campaignParty) })
            : t("encounters.editor.partyHintPlain")
        }}
      </p>
      <ToggleSwitch
        :model-value="form.ownParty"
        :label="t('encounters.editor.ownParty')"
        @update:model-value="switchParty"
      />
      <div
        v-if="form.ownParty"
        class="grid gap-4 md:grid-cols-2"
      >
        <FormField
          v-slot="f"
          :label="t('encounters.editor.partySize')"
          name="partySize"
          required
          :hint="t('encounters.editor.partySizeHint')"
          :error="error('partySize')"
        >
          <TextInput
            :id="f.id"
            v-model="form.partySize"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('encounters.editor.partyLevel')"
          name="partyLevel"
          required
          :hint="t('encounters.editor.partyLevelHint')"
          :error="error('partyLevel')"
        >
          <TextInput
            :id="f.id"
            v-model="form.partyLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
      </div>
    </fieldset>

    <FormField
      v-slot="f"
      :label="t('encounters.editor.difficultyOverride')"
      name="difficultyOverride"
      :hint="t('encounters.editor.difficultyOverrideHint')"
    >
      <SelectInput
        :id="f.id"
        v-model="form.difficultyOverride"
        :options="overrideOptions"
        :aria-describedby="f.describedby"
      />
    </FormField>
  </div>
</template>

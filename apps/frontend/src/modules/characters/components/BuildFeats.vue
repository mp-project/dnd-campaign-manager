<script setup lang="ts">
/** The feats a build has beside its background's, each with its choices, and a field for one more. */
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useAppI18n, useGlossary } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { MAX_FEATS, withFeat } from "../build";
import type { CharacterBuilder } from "../characterBuild";
import BuildChoices from "./BuildChoices.vue";

const props = defineProps<{ builder: CharacterBuilder; campaignId: string }>();

const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const edition = useCampaignEdition();
/** The choices of the feat in row `index`; those of a background's feat belong to the background. */
const choicesOf = (index: number) => props.builder.choices.filter((choice) => choice.path[0] === "feats" && choice.path[1] === index);
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-[0.875rem] text-ink-2">
      {{ t("characters.wizard.featsHint") }}
    </p>
    <div
      v-for="(row, index) in builder.build.feats"
      :key="row.key"
      class="flex flex-col gap-4"
    >
      <div class="grid grid-cols-[1fr_auto] items-end gap-3">
        <FormField :label="glossary('feat', edition)">
          <template #default="{ id }">
            <ContentReferenceInput
              :id="id"
              :model-value="row.featAssetId"
              :campaign-id="campaignId"
              :types="['FEAT']"
              icon="nav-talente"
              hide-remove
              @update:model-value="builder.change(withFeat(builder.build, index, $event))"
            />
          </template>
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          :label="t('characters.wizard.removeFeat')"
          @click="builder.change(withFeat(builder.build, index, null))"
        />
      </div>
      <BuildChoices
        :builder="builder"
        :campaign-id="campaignId"
        :choices="choicesOf(index)"
      />
    </div>
    <FormField
      v-if="builder.build.feats.length < MAX_FEATS"
      :label="t('characters.wizard.addFeat')"
    >
      <template #default="{ id }">
        <ContentReferenceInput
          :id="id"
          :key="builder.build.feats.length"
          :model-value="null"
          :campaign-id="campaignId"
          :types="['FEAT']"
          icon="nav-talente"
          @update:model-value="builder.change(withFeat(builder.build, builder.build.feats.length, $event))"
        />
      </template>
    </FormField>
  </div>
</template>

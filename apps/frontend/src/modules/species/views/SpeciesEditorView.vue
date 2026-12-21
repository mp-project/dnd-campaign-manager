<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own species in the content window (child route of the
 * list: `…/neu`, `…/:species/bearbeiten`). Sections: basics, the cover
 * picture (saved at once, once the species exists), size and movement, age and physique, granted
 * features (from a character level, parameters fixed or from the character), variant groups, text
 * sections, description and links. The variants themselves are written in their own drawer from
 * the species dialog; their groups and grant keys bind what may change here.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import ContentTranslationButton from "@/modules/import-export/components/ContentTranslationButton.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import FeatureGrantRow from "@/modules/features/components/FeatureGrantRow.vue";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import { useSpeciesFormat } from "../format";
import type { FullSpecies } from "../api";
import SpeciesAgeSection from "../components/SpeciesAgeSection.vue";
import SpeciesFields from "../components/SpeciesFields.vue";
import SpeciesTextSectionsSection from "../components/SpeciesTextSectionsSection.vue";
import SpeciesValuesSection from "../components/SpeciesValuesSection.vue";
import VariantGroupsSection from "../components/VariantGroupsSection.vue";
import { editableSpeciesQuery, editableVariantsQuery } from "../queries";
import { blankSpeciesGrant, FIELD_SECTIONS, type SpeciesErrorField, type SpeciesSection, useSpeciesEditing } from "../speciesEditing";
import { useSpeciesI18n } from "../i18n";

const { t } = useSpeciesI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const speciesId = computed(() => (typeof route.params.species === "string" ? (parseRefSegment(route.params.species)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableSpeciesQuery(id, speciesId.value ?? ""),
  () => !!speciesId.value,
);
const variantsQuery = useCampaignQuery(
  campaignId,
  (id) => editableVariantsQuery(id, speciesId.value ?? ""),
  () => !!speciesId.value,
);
const species = computed<FullSpecies | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));
const variants = computed(() => (speciesId.value ? (variantsQuery.data.value ?? []) : []));
const editing = useSpeciesEditing({ campaignId, species, variants, key: () => speciesId.value ?? "new" });
/** Grant keys are unique across the species and every one of its variants. */
const grantKeys = computed(() => [...editing.form.featureGrants, ...variants.value.flatMap((variant) => variant.featureGrants)]);
const usage = computed(() =>
  variants.value.reduce<Record<string, number>>((counts, variant) => ({ ...counts, [variant.variantGroupCode]: (counts[variant.variantGroupCode] ?? 0) + 1 }), {}),
);
const levelError = (index: number) => editing.partErrors[`featureGrants.${index}.level`] ?? "";

const section = ref<SpeciesSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...((
    [
      ["basics", "orig-info"],
      ["picture", "ui-image"],
      ["values", "ui-move"],
      ["age", "ui-hourglass"],
      ["features", "ui-sparkle"],
      ["variants", "ui-users"],
      ["sections", "ui-scroll"],
      ["text", "orig-beschreibung"],
      ["links", "orig-verknuepfung"],
    ] as const
  ).map(([id, icon]) => ({
    id,
    icon,
    // i18n-dynamic: species.editor.sectionsNav.*
    label: t(`species.editor.sectionsNav.${id}`),
    description: t(`species.editor.sectionsNav.${id}Hint`),
  }))), historySection.value]);
const list = computed(() => ({ name: "campaign-species", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (speciesId.value ? { name: "campaign-species-species", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("species.toast.saved", { name: stored.name }));
    if (!speciesId.value) {
      await router.replace({ name: "campaign-species-edit", params: { ...route.params, species: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  // Show the first section with a marked field, then the field itself.
  const first = (Object.keys(FIELD_SECTIONS) as SpeciesErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
const format = useSpeciesFormat();
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="speciesId ? (species?.name ?? t('species.editor.titleEdit')) : t('species.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="species?.status"
    :summary="species?.summary"
    icon="nav-spezies"
    :save-label="t('species.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!speciesId || !!species && (!variantsQuery.isPending.value && !variantsQuery.isError.value))"
    @save="save"
  >
    <template
      v-if="species && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="species.assetId"
        icon="nav-spezies"
      />
    </template>
    <template
      v-if="species"
      #facts
    >
      <span class="text-[0.9375rem] text-ink-2">{{ [format.creatureType(species.creatureType), format.sizes(species.sizeOptions), format.speed(species.movementModes)].filter(Boolean).join(" · ") }}</span>
    </template>
    <template
      v-if="species"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="species.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <!-- The variants bind groups and grant keys: the form waits for them, so nothing in use can be removed. -->
      <SkeletonSwitch
        v-if="speciesId && (loaded.isPending.value || variantsQuery.isPending.value)"
        loading
      >
        <template #skeleton>
          <FormSkeleton
            bare
            no-footer
            :fields="5"
          />
        </template>
      </SkeletonSwitch>
      <InfoNote
        v-else-if="speciesId && (loaded.isError.value || !species || variantsQuery.isError.value)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value ?? variantsQuery.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <template v-else-if="campaignId">
        <VersionConflictNote
          v-if="editing.conflict.value"
          class="mb-4"
          :busy="editing.busy.value"
          :asked="editing.asked.value"
          @reload="editing.reset()"
          @keep="editing.keep(save)"
        />
        <InfoNote
          v-else-if="editing.failure.value"
          tone="danger"
          class="mb-4"
          announce
        >
          {{ editing.failure.value }}
        </InfoNote>
        <template v-if="current === 'picture'">
          <CoverPicker
            v-if="species"
            :campaign-id="campaignId"
            :asset-id="species.assetId"
            :default-alt="species.name"
          />
          <InfoNote v-else>
            {{ t("species.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="species"
            :campaign-id="campaignId"
            :asset-id="species.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("species.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="species && campaignId"
            :campaign-id="campaignId"
            :asset-id="species.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <SpeciesValuesSection
          v-else-if="current === 'values'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <SpeciesAgeSection
          v-else-if="current === 'age'"
          v-model:form="editing.form"
          :errors="editing.errors"
        />
        <div
          v-else-if="current === 'features'"
          class="flex flex-col gap-3"
        >
          <p class="meta">
            {{ t("species.editor.featuresHint") }}
          </p>
          <p
            v-if="!editing.form.featureGrants.length"
            class="text-ink-2"
          >
            {{ t("species.editor.noFeatures") }}
          </p>
          <FeatureGrantRow
            v-for="(grant, index) in editing.form.featureGrants"
            :key="grant.key"
            :model-value="grant"
            :campaign-id="campaignId"
            :index="index"
            :errors="editing.partErrors"
            @remove="editing.form.featureGrants = editing.form.featureGrants.filter((_, at) => at !== index)"
          >
            <template #options>
              <FormField
                v-slot="f"
                :label="t('species.editor.level')"
                :hint="t('species.editor.levelHint')"
                required
                :error="levelError(index)"
                class="w-40"
              >
                <TextInput
                  :id="f.id"
                  v-model="grant.level"
                  inputmode="numeric"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                  :aria-required="f.required || undefined"
                />
              </FormField>
            </template>
          </FeatureGrantRow>
          <div>
            <BaseButton
              icon="aktion-hinzufuegen"
              :disabled="editing.form.featureGrants.length >= 50"
              @click="editing.form.featureGrants = [...editing.form.featureGrants, blankSpeciesGrant(grantKeys)]"
            >
              {{ t("species.editor.addFeature") }}
            </BaseButton>
          </div>
        </div>
        <VariantGroupsSection
          v-else-if="current === 'variants'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :usage="usage"
          :stored="!!species"
        />
        <SpeciesTextSectionsSection
          v-else-if="current === 'sections'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <SpeciesFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'text' ? 'text' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

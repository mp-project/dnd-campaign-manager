<script setup lang="ts">
/**
 * Creating and changing a variant of one of the campaign's own species in the content window
 * (`…/:species/varianten/neu?gruppe=<code>`, `…/:species/varianten/:variant/bearbeiten`). Sections: basics (name, group, summary, status, whether it goes
 * to the players with the species or stays with the game master), the cover picture (once it
 * exists), granted features from a character level, description and links.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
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
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import FeatureGrantRow from "@/modules/features/components/FeatureGrantRow.vue";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import type { FullSpecies, FullVariant } from "../api";
import { useSpeciesI18n } from "../i18n";
import { editableSpeciesQuery, editableVariantQuery, editableVariantsQuery } from "../queries";
import { blankSpeciesGrant } from "../speciesEditing";
import { useVariantEditing, VARIANT_FIELD_SECTIONS, type VariantErrorField, type VariantSection } from "../variantEditing";

const { t } = useSpeciesI18n();
const { inLibrary } = useLibraryRulesets();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();

const idOf = (param: unknown) => (typeof param === "string" ? (parseRefSegment(param)?.id ?? null) : null);
const speciesId = computed(() => idOf(route.params.species));
const variantId = computed(() => idOf(route.params.variant));

const speciesQuery = useCampaignQuery(
  campaignId,
  (id) => editableSpeciesQuery(id, speciesId.value ?? ""),
  () => !!speciesId.value,
);
const variantsQuery = useCampaignQuery(
  campaignId,
  (id) => editableVariantsQuery(id, speciesId.value ?? ""),
  () => !!speciesId.value,
);
const variantQuery = useCampaignQuery(
  campaignId,
  (id) => editableVariantQuery(id, speciesId.value ?? "", variantId.value ?? ""),
  () => !!speciesId.value && !!variantId.value,
);
const species = computed<FullSpecies | null>(() => (speciesQuery.data.value?.view === "FULL" ? speciesQuery.data.value : null));
const variant = computed<FullVariant | null>(() => (variantId.value && variantQuery.data.value?.view === "FULL" ? variantQuery.data.value : null));
/** The species' other variants: their grant keys are taken. */
const others = computed(() => (variantsQuery.data.value ?? []).filter((other) => other.id !== variantId.value));
const editing = useVariantEditing({
  campaignId,
  species,
  variant,
  others,
  group: () => (typeof route.query.gruppe === "string" ? route.query.gruppe : (species.value?.variantGroups[0]?.code ?? "")),
  key: () => `${speciesId.value}:${variantId.value ?? "new"}`,
});
const grantKeys = computed(() => [...editing.form.featureGrants, ...(species.value?.featureGrants ?? []), ...others.value.flatMap((other) => other.featureGrants)]);
const levelError = (index: number) => editing.partErrors[`featureGrants.${index}.level`] ?? "";

const loading = computed(
  () => speciesQuery.isPending.value || variantsQuery.isPending.value || (!!variantId.value && variantQuery.isPending.value),
);
const failed = computed(
  () => speciesQuery.isError.value || variantsQuery.isError.value || variantQuery.isError.value || !species.value || (!!variantId.value && !variant.value),
);
const loadError = computed(() => speciesQuery.error.value ?? variantsQuery.error.value ?? variantQuery.error.value);

const groupOptions = computed(() =>
  [...(species.value?.variantGroups ?? [])].sort((a, b) => a.displayOrder - b.displayOrder).map((group) => ({ value: group.code, label: group.name })),
);
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);

const section = ref<VariantSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...((
    [
      ["basics", "orig-info"],
      ["picture", "ui-image"],
      ["features", "ui-sparkle"],
      ["text", "orig-beschreibung"],
      ["links", "orig-verknuepfung"],
    ] as const
  ).map(([id, icon]) => ({
    id,
    icon,
    // i18n-dynamic: species.variants.editor.sectionsNav.*
    label: t(`species.variants.editor.sectionsNav.${id}`),
    description: t(`species.variants.editor.sectionsNav.${id}Hint`),
  }))), historySection.value]);
/** Back to the species dialog. */
const list = computed(() => ({ name: "campaign-species", params: { campaign: route.params.campaign }, query: overview.value.query }));
/** The species the variant belongs to: the window's first tab. */
const overview = computed(() => ({
  name: "campaign-species-species",
  params: { campaign: route.params.campaign, species: route.params.species },
  query: Object.fromEntries(Object.entries(route.query).filter(([key]) => key !== "gruppe")),
}));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("species.variants.toast.saved", { name: stored.name }));
    if (!variantId.value) {
      await router.replace({ name: "campaign-species-variant-edit", params: { ...route.params, variant: toRefSegment(stored.id) }, query: overview.value.query });
    }
    return;
  }
  const first = (Object.keys(VARIANT_FIELD_SECTIONS) as VariantErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = VARIANT_FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :view-to="overview"
    :view-label="species?.name"
    :title="variantId ? (variant?.name ?? t('species.variants.editor.titleEdit')) : t('species.variants.editor.titleNew', { species: species?.name ?? '' })"
    :sections="sections"
    :status="variant?.status"
    :summary="variant?.summary"
    icon="nav-spezies"
    :save-label="t('species.variants.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && !loading && !failed && species?.status !== 'ARCHIVED'"
    @save="save"
  >
    <template
      v-if="variant && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="variant.assetId"
        icon="nav-spezies"
      />
    </template>
    <template
      v-if="variant"
      #facts
    >
      <span class="text-[0.9375rem] text-ink-2">{{ species?.name }}</span>
    </template>
    <template
      v-if="variant"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="variant.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="loading"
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
        v-else-if="failed"
        tone="danger"
      >
        {{ t(errorMessageKey(loadError)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <InfoNote
        v-else-if="species?.status === 'ARCHIVED'"
        tone="warn"
      >
        {{ t("species.variants.editor.speciesArchived") }}
      </InfoNote>
      <template v-else-if="campaignId && species">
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

        <div
          v-if="current === 'basics'"
          class="flex flex-col gap-5"
        >
          <FormField
            v-slot="f"
            :label="t('species.variants.editor.name')"
            name="name"
            required
            :error="editing.errors.name"
          >
            <TextInput
              :id="f.id"
              v-model="editing.form.name"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('species.variants.editor.group')"
            name="variantGroupCode"
            required
            :hint="t('species.variants.editor.groupHint')"
            :error="editing.errors.variantGroupCode"
          >
            <SelectInput
              :id="f.id"
              v-model="editing.form.variantGroupCode"
              :options="groupOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :aria-required="f.required || undefined"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('species.editor.summary')"
            name="summary"
            :error="editing.errors.summary"
          >
            <TextInput
              :id="f.id"
              v-model="editing.form.summary"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            :label="t('species.editor.status')"
            name="status"
            :hint="inLibrary() ? t('campaigns.library.statusHint') : t('species.variants.editor.statusHint')"
          >
            <SegmentedControl
              v-model="editing.form.status"
              :options="statusOptions"
              :label="t('species.editor.status')"
            />
          </FormField>
          <ToggleSwitch
            v-if="!inLibrary()"
            v-model="editing.form.releasedToPlayers"
            :label="t('species.variants.editor.withSpecies')"
            :description="t('species.variants.editor.withSpeciesHint')"
          />
        </div>

        <template v-else-if="current === 'picture'">
          <CoverPicker
            v-if="variant"
            :campaign-id="campaignId"
            :asset-id="variant.assetId"
            :default-alt="variant.name"
          />
          <InfoNote v-else>
            {{ t("species.editor.pictureAfterSave") }}
          </InfoNote>
        </template>

        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="variant"
            :campaign-id="campaignId"
            :asset-id="variant.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("species.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="variant && campaignId"
            :campaign-id="campaignId"
            :asset-id="variant.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>

        <div
          v-else-if="current === 'features'"
          class="flex flex-col gap-3"
        >
          <p class="meta">
            {{ t("species.variants.editor.featuresHint") }}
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

        <FormField
          v-else
          v-slot="f"
          :label="t('species.editor.description')"
          name="description"
          :error="editing.errors.description"
        >
          <RichTextEditor
            :id="f.id"
            v-model="editing.form.description"
            :invalid="f.invalid"
          />
        </FormField>
      </template>
    </template>
  </EditorDrawer>
</template>

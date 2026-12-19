<script setup lang="ts">
/**
 * Changing one of the campaign's own features in the editor drawer, over whatever it was opened
 * from (`openFeatureEditor`). Sections: basics, parameters, choices, resources, tables, activations,
 * effects, improved or replaced features, text with own sections, and links.
 */
import { computed, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignQuery } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import LanguageVersionSwitch from "@/modules/import-export/components/LanguageVersionSwitch.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import type { FullFeature } from "../api";
import { openFeatureEditor } from "../editor";
import { FEATURE_FIELD_SECTIONS, type FeatureErrorField, type FeatureSection, useFeatureEditing } from "../featureEditing";
import { editableFeatureQuery } from "../queries";
import FeatureActivationsSection from "./FeatureActivationsSection.vue";
import FeatureChoicesSection from "./FeatureChoicesSection.vue";
import FeatureEffectsSection from "./FeatureEffectsSection.vue";
import FeatureFields from "./FeatureFields.vue";
import FeatureParametersSection from "./FeatureParametersSection.vue";
import FeatureResourcesSection from "./FeatureResourcesSection.vue";
import FeatureScalingSection from "./FeatureScalingSection.vue";
import FeatureSupersedesSection from "./FeatureSupersedesSection.vue";

const props = defineProps<{ campaignId: string; featureId: string }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useAppI18n();
const toast = useToast();
const campaignId = computed<string | null>(() => props.campaignId);
const campaign = useCampaignQuery(campaignId, campaignQuery);
const readOnly = computed(() => !!campaign.data.value?.readOnly);

const loaded = useCampaignQuery(campaignId, (id) => editableFeatureQuery(id, props.featureId));
const item = computed<FullFeature | null>(() => (loaded.data.value?.view === "FULL" ? (loaded.data.value as FullFeature) : null));
const editing = useFeatureEditing({ campaignId, item });
const loading = computed(() => loaded.isPending.value);
const failed = computed(() => loaded.isError.value || !item.value);

const section = ref<FeatureSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [
  ...(
    [
      ["basics", "orig-info"],
      ["parameters", "ui-sparkle"],
      ["choices", "ui-list"],
      ["resources", "ui-grid"],
      ["scaling", "ui-grid"],
      ["activations", "ui-sparkle"],
      ["effects", "ui-sparkle"],
      ["supersedes", "nav-regelwerk"],
      ["text", "orig-beschreibung"],
      ["links", "orig-verknuepfung"],
    ] as const
  ).map(([id, icon]) => ({
    id,
    icon,
    // i18n-dynamic: features.editor.sectionsNav.*
    label: t(`features.editor.sectionsNav.${id}`),
    description: t(`features.editor.sectionsNav.${id}Hint`),
  })),
  historySection.value,
]);

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("features.editor.saved", { name: stored.name }));
    emit("close");
    return;
  }
  const first = (Object.keys(FEATURE_FIELD_SECTIONS) as FeatureErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = FEATURE_FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="item?.name ?? t('features.editor.title')"
    :sections="sections"
    :status="item?.status"
    icon="nav-regelwerk"
    :save-label="t('features.editor.save')"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!readOnly && !loading && !failed"
    :close-with="() => emit('close')"
    layer="top"
    @save="save"
  >
    <template
      v-if="item"
      #actions="{ confirm }"
    >
      <LanguageVersionSwitch
        :campaign-id="props.campaignId"
        :asset-id="item.assetId"
        :choose="(_assetId, found) => confirm(() => openFeatureEditor(props.campaignId, found.id))"
      />
    </template>
    <template #default="{ section: shown }">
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
        v-else-if="failed || !item"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="readOnly" />
      <template v-else>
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
        <LinkedContent
          v-if="shown === 'links'"
          :campaign-id="campaignId!"
          :asset-id="item.assetId"
          editable
        />
        <HistoryPanel
          v-else-if="shown === 'history'"
          :campaign-id="campaignId!"
          :asset-id="item.assetId"
        />
        <FeatureParametersSection
          v-else-if="shown === 'parameters'"
          v-model:form="editing.form"
          :campaign-id="props.campaignId"
          :part-errors="editing.partErrors"
        />
        <FeatureChoicesSection
          v-else-if="shown === 'choices'"
          v-model:form="editing.form"
          :campaign-id="props.campaignId"
          :part-errors="editing.partErrors"
        />
        <FeatureResourcesSection
          v-else-if="shown === 'resources'"
          v-model:form="editing.form"
          :part-errors="editing.partErrors"
        />
        <FeatureScalingSection
          v-else-if="shown === 'scaling'"
          v-model:form="editing.form"
          :campaign-id="props.campaignId"
          :part-errors="editing.partErrors"
        />
        <FeatureActivationsSection
          v-else-if="shown === 'activations'"
          v-model:form="editing.form"
          :part-errors="editing.partErrors"
        />
        <FeatureEffectsSection
          v-else-if="shown === 'effects'"
          v-model:form="editing.form"
          :campaign-id="props.campaignId"
          :part-errors="editing.partErrors"
        />
        <FeatureSupersedesSection
          v-else-if="shown === 'supersedes'"
          v-model:form="editing.form"
          :campaign-id="props.campaignId"
          :asset-id="item.assetId"
          :part-errors="editing.partErrors"
        />
        <FeatureFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :part="shown === 'text' ? 'text' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

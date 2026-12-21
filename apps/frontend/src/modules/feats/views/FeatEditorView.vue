<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own feats in the content window (child route of the
 * list: `…/neu`, `…/:feat/bearbeiten`). Sections: basics (with how
 * often it may be taken), the cover picture (saved at once, once the feat exists), prerequisites,
 * choices, granted features (parameters fixed, from the character or from a choice), description
 * and links.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import ContentTranslationButton from "@/modules/import-export/components/ContentTranslationButton.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import FeatureGrantRow from "@/modules/features/components/FeatureGrantRow.vue";
import { blankGrant } from "@/modules/features/grants";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import FeatBadges from "../components/FeatBadges.vue";
import type { FullFeat } from "../api";
import FeatChoicesSection from "../components/FeatChoicesSection.vue";
import FeatFields from "../components/FeatFields.vue";
import PrerequisiteGroup from "../components/PrerequisiteGroup.vue";
import { CHECK_MODES, FIELD_SECTIONS, type FeatErrorField, type FeatSection, useFeatEditing } from "../featEditing";
import { FEAT_CATEGORIES } from "../model";
import { editableFeatQuery, featCategoriesQuery } from "../queries";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const featId = computed(() => (typeof route.params.feat === "string" ? (parseRefSegment(route.params.feat)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableFeatQuery(id, featId.value ?? ""),
  () => !!featId.value,
);
const feat = computed<FullFeat | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));
const categories = useCampaignQuery(campaignId, (id) => featCategoriesQuery(id));
const editing = useFeatEditing({ campaignId, feat, key: () => featId.value });
/** The choices a granted feature's parameter may take its value from. */
const choices = computed(() => editing.form.choices.map((row) => ({ key: row.key, label: row.label.trim() || row.key })));

// i18n-dynamic: feats.editor.checkModes.*
const checkModeOptions = CHECK_MODES.map((value) => ({ value, label: t(`feats.editor.checkModes.${value}`) }));

const section = ref<FeatSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...([
  { id: "basics", label: t("feats.editor.sectionsNav.basics"), icon: "orig-info" as const, description: t("feats.editor.sectionsNav.basicsHint") },
  { id: "picture", label: t("feats.editor.sectionsNav.picture"), icon: "ui-image" as const, description: t("feats.editor.sectionsNav.pictureHint") },
  { id: "prerequisites", label: t("feats.editor.sectionsNav.prerequisites"), icon: "ui-check-circle" as const, description: t("feats.editor.sectionsNav.prerequisitesHint") },
  { id: "choices", label: t("feats.editor.sectionsNav.choices"), icon: "ui-list" as const, description: t("feats.editor.sectionsNav.choicesHint") },
  { id: "features", label: t("feats.editor.sectionsNav.features"), icon: "ui-sparkle" as const, description: t("feats.editor.sectionsNav.featuresHint") },
  { id: "text", label: t("feats.editor.sectionsNav.text"), icon: "orig-beschreibung" as const, description: t("feats.editor.sectionsNav.textHint") },
  { id: "links", label: t("feats.editor.sectionsNav.links"), icon: "orig-verknuepfung" as const, description: t("feats.editor.sectionsNav.linksHint") },
]), historySection.value]);
const list = computed(() => ({ name: "campaign-feats", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (featId.value ? { name: "campaign-feats-feat", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("feats.toast.saved", { name: stored.name }));
    if (!featId.value) {
      await router.replace({ name: "campaign-feats-edit", params: { ...route.params, feat: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  // Show the first section with a marked field, then the field itself.
  const first = (Object.keys(FIELD_SECTIONS) as FeatErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="featId ? (feat?.name ?? t('feats.editor.titleEdit')) : t('feats.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="feat?.status"
    :summary="feat?.summary"
    icon="nav-talente"
    :save-label="t('feats.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!featId || !!feat)"
    @save="save"
  >
    <template
      v-if="feat && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="feat.assetId"
        icon="nav-talente"
      />
    </template>
    <template
      v-if="feat"
      #facts
    >
      <FeatBadges :entry="feat" />
    </template>
    <template
      v-if="feat"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="feat.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="featId && loaded.isPending.value"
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
        v-else-if="featId && (loaded.isError.value || !feat)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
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
            v-if="feat"
            :campaign-id="campaignId"
            :asset-id="feat.assetId"
            :default-alt="feat.name"
          />
          <InfoNote v-else>
            {{ t("feats.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="feat"
            :campaign-id="campaignId"
            :asset-id="feat.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("feats.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="feat && campaignId"
            :campaign-id="campaignId"
            :asset-id="feat.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <div
          v-else-if="current === 'prerequisites'"
          class="flex flex-col gap-4"
        >
          <p class="meta">
            {{ t("feats.editor.prerequisitesHint") }}
          </p>
          <p
            v-if="editing.errors.prerequisites && !Object.keys(editing.partErrors).some((path) => path.startsWith('prerequisites.'))"
            class="text-danger"
          >
            {{ editing.errors.prerequisites }}
          </p>
          <p
            v-if="!editing.form.prerequisites.rows.length"
            class="text-ink-2"
          >
            {{ t("feats.editor.noPrerequisites") }}
          </p>
          <PrerequisiteGroup
            v-model="editing.form.prerequisites"
            :campaign-id="campaignId"
            :feat-asset-id="feat?.assetId ?? null"
            path="prerequisites"
            :depth="1"
            :errors="editing.partErrors"
          />
          <FormField
            v-if="editing.form.prerequisites.rows.length || editing.form.minimumCharacterLevel"
            :label="t('feats.editor.checkMode')"
            name="prerequisiteCheckMode"
            :hint="t('feats.editor.checkModeHint')"
          >
            <SegmentedControl
              v-model="editing.form.prerequisiteCheckMode"
              :options="checkModeOptions"
              :label="t('feats.editor.checkMode')"
            />
          </FormField>
        </div>
        <FeatChoicesSection
          v-else-if="current === 'choices'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <div
          v-else-if="current === 'features'"
          class="flex flex-col gap-3"
        >
          <p class="meta">
            {{ t("feats.editor.featuresHint") }}
          </p>
          <p
            v-if="!editing.form.featureGrants.length"
            class="text-ink-2"
          >
            {{ t("feats.editor.noFeatures") }}
          </p>
          <FeatureGrantRow
            v-for="(grant, index) in editing.form.featureGrants"
            :key="grant.key"
            :model-value="grant"
            :campaign-id="campaignId"
            :index="index"
            :errors="editing.partErrors"
            :choices="choices"
            @remove="editing.form.featureGrants = editing.form.featureGrants.filter((_, at) => at !== index)"
          />
          <div>
            <BaseButton
              icon="aktion-hinzufuegen"
              :disabled="editing.form.featureGrants.length >= 20"
              @click="editing.form.featureGrants = [...editing.form.featureGrants, blankGrant(editing.form.featureGrants)]"
            >
              {{ t("feats.editor.addFeature") }}
            </BaseButton>
          </div>
        </div>
        <FeatFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :categories="categories.data.value?.categories ?? FEAT_CATEGORIES"
          :part="current === 'text' ? 'text' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

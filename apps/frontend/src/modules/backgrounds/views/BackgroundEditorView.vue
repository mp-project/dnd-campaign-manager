<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own backgrounds in the content window (child route of
 * the list: `…/neu`, `…/:background/bearbeiten`). Sections: basics,
 * the cover picture (saved at once, once the background exists), ability scores, proficiencies,
 * feat, granted features (parameters fixed or from the character), equipment, text sections, roll
 * tables, description and links. What the campaign's edition allows decides what is offered.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign, useRuleset } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import ContentTranslationButton from "@/modules/import-export/components/ContentTranslationButton.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import { featCategoriesQuery } from "@/modules/feats/queries";
import FeatureGrantRow from "@/modules/features/components/FeatureGrantRow.vue";
import { blankGrant } from "@/modules/features/grants";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";
import Badge from "@/components/base/Badge.vue";

import type { FullBackground } from "../api";
import { type BackgroundErrorField, type BackgroundSection, FIELD_SECTIONS, remarksOf, useBackgroundEditing } from "../backgroundEditing";
import BackgroundAbilitiesSection from "../components/BackgroundAbilitiesSection.vue";
import BackgroundFields from "../components/BackgroundFields.vue";
import EquipmentSection from "../components/EquipmentSection.vue";
import FeatGrantsSection from "../components/FeatGrantsSection.vue";
import ProficiencyGrantsSection from "../components/ProficiencyGrantsSection.vue";
import PromptTablesSection from "../components/PromptTablesSection.vue";
import TextSectionsSection from "../components/TextSectionsSection.vue";
import { editableBackgroundQuery } from "../queries";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const backgroundId = computed(() =>
  typeof route.params.background === "string" ? (parseRefSegment(route.params.background)?.id ?? null) : null,
);
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableBackgroundQuery(id, backgroundId.value ?? ""),
  () => !!backgroundId.value,
);
const background = computed<FullBackground | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));
const ruleset = useRuleset(() => campaign.value?.rulesetId);
const edition = computed(() => ruleset.data.value?.editionYear ?? null);
const categories = useCampaignQuery(campaignId, (id) => featCategoriesQuery(id));
const editing = useBackgroundEditing({
  campaignId,
  background,
  edition,
  // A new background starts with the ability rule of the edition, once that is known.
  key: () => backgroundId.value ?? `new:${edition.value ?? ""}`,
});
const grantKeys = computed(() => [...editing.form.proficiencyGrants, ...editing.form.featGrants, ...editing.form.featureGrants]);

const section = ref<BackgroundSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...((
    [
      ["basics", "orig-info"],
      ["picture", "ui-image"],
      ["abilities", "orig-wuerfel"],
      ["proficiencies", "ui-check-circle"],
      ["feat", "nav-talente"],
      ["features", "ui-sparkle"],
      ["equipment", "orig-truhe"],
      ["sections", "ui-scroll"],
      ["tables", "aktion-wuerfeln"],
      ["text", "orig-beschreibung"],
      ["links", "orig-verknuepfung"],
    ] as const
  ).map(([id, icon]) => ({
    id,
    icon,
    // i18n-dynamic: backgrounds.editor.sectionsNav.*
    label: t(`backgrounds.editor.sectionsNav.${id}`),
    description: t(`backgrounds.editor.sectionsNav.${id}Hint`),
  }))), historySection.value]);
/** Remarks on the content of the open section (`remarksOf`): they inform, saving goes on. */
const sectionRemarks = computed(() => remarksOf(editing.form, edition.value).filter((remark) => remark.section === section.value));
const list = computed(() => ({ name: "campaign-backgrounds", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (backgroundId.value ? { name: "campaign-backgrounds-background", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("backgrounds.toast.saved", { name: stored.name }));
    if (!backgroundId.value) {
      await router.replace({ name: "campaign-backgrounds-edit", params: { ...route.params, background: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  // Show the first section with a marked field, then the field itself.
  const first = (Object.keys(FIELD_SECTIONS) as BackgroundErrorField[]).find((field) => editing.errors[field]);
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
    :title="backgroundId ? (background?.name ?? t('backgrounds.editor.titleEdit')) : t('backgrounds.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="background?.status"
    :summary="background?.summary"
    icon="nav-hintergruende"
    :save-label="t('backgrounds.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!backgroundId || !!background)"
    @save="save"
  >
    <template
      v-if="background && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="background.assetId"
        icon="nav-hintergruende"
      />
    </template>
    <template
      v-if="background"
      #facts
    >
      <Badge
        v-if="background.customizationMode === 'RULESET_CUSTOMIZABLE'"
        tone="sand"
      >
        {{ t("backgrounds.customizable") }}
      </Badge>
    </template>
    <template
      v-if="background"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="background.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="backgroundId && loaded.isPending.value"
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
        v-else-if="backgroundId && (loaded.isError.value || !background)"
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
        <InfoNote
          v-if="sectionRemarks.length"
          tone="warn"
          class="mb-4"
          data-testid="background-remarks"
        >
          {{ t("backgrounds.editor.remarks.title") }}
          <ul class="mt-1 list-disc pl-5">
            <li
              v-for="remark in sectionRemarks"
              :key="remark.key"
            >
              <!-- i18n-dynamic: backgrounds.editor.remarks.* -->
              {{ t(`backgrounds.editor.remarks.${remark.key}` as never) }}
            </li>
          </ul>
        </InfoNote>
        <template v-if="current === 'picture'">
          <CoverPicker
            v-if="background"
            :campaign-id="campaignId"
            :asset-id="background.assetId"
            :default-alt="background.name"
          />
          <InfoNote v-else>
            {{ t("backgrounds.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="background"
            :campaign-id="campaignId"
            :asset-id="background.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("backgrounds.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="background && campaignId"
            :campaign-id="campaignId"
            :asset-id="background.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <BackgroundAbilitiesSection
          v-else-if="current === 'abilities'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :edition="edition"
        />
        <ProficiencyGrantsSection
          v-else-if="current === 'proficiencies'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <FeatGrantsSection
          v-else-if="current === 'feat'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :edition="edition"
          :categories="categories.data.value?.categories ?? []"
        />
        <div
          v-else-if="current === 'features'"
          class="flex flex-col gap-3"
        >
          <p class="meta">
            {{ t("backgrounds.editor.featuresHint") }}
          </p>
          <p
            v-if="!editing.form.featureGrants.length"
            class="text-ink-2"
          >
            {{ t("backgrounds.editor.noFeatures") }}
          </p>
          <FeatureGrantRow
            v-for="(grant, index) in editing.form.featureGrants"
            :key="grant.key"
            :model-value="grant"
            :campaign-id="campaignId"
            :index="index"
            :errors="editing.partErrors"
            @remove="editing.form.featureGrants = editing.form.featureGrants.filter((_, at) => at !== index)"
          />
          <div>
            <BaseButton
              icon="aktion-hinzufuegen"
              :disabled="editing.form.featureGrants.length >= 30"
              @click="editing.form.featureGrants = [...editing.form.featureGrants, blankGrant(grantKeys)]"
            >
              {{ t("backgrounds.editor.addFeature") }}
            </BaseButton>
          </div>
        </div>
        <EquipmentSection
          v-else-if="current === 'equipment'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <TextSectionsSection
          v-else-if="current === 'sections'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <PromptTablesSection
          v-else-if="current === 'tables'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <BackgroundFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :edition="edition"
          :part="current === 'text' ? 'text' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own classes in the content window (child route of the
 * list: `…/neu`, `…/:class/bearbeiten`). Sections: basics, the cover
 * picture (saved at once, once the class exists), proficiencies, starting equipment, the class
 * table's own columns, features by level, choices, spellcasting, multiclassing, description and
 * links. The subclasses are managed from the class dialog.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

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
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";
import Badge from "@/components/base/Badge.vue";

import { useClassFormat } from "../format";
import type { FullClass } from "../api";
import { type ClassErrorField, type ClassSection, FIELD_SECTIONS, useClassEditing } from "../classEditing";
import ClassChoicesSection from "../components/ClassChoicesSection.vue";
import ClassEquipmentSection from "../components/ClassEquipmentSection.vue";
import ClassFeaturesSection from "../components/ClassFeaturesSection.vue";
import ClassFields from "../components/ClassFields.vue";
import ClassMulticlassSection from "../components/ClassMulticlassSection.vue";
import ClassProficienciesSection from "../components/ClassProficienciesSection.vue";
import ClassSpellcastingSection from "../components/ClassSpellcastingSection.vue";
import ClassTableSection from "../components/ClassTableSection.vue";
import { editableClassQuery } from "../queries";
import { CASTING_TONE } from "../model";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const classId = computed(() => (typeof route.params.class === "string" ? (parseRefSegment(route.params.class)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableClassQuery(id, classId.value ?? ""),
  () => !!classId.value,
);
const item = computed<FullClass | null>(() => (loaded.data.value?.view === "FULL" ? (loaded.data.value as FullClass) : null));
const editing = useClassEditing({ campaignId, item, key: () => classId.value ?? "new" });

const section = ref<ClassSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...((
    [
      ["basics", "orig-info"],
      ["picture", "ui-image"],
      ["proficiencies", "ui-shield"],
      ["equipment", "nav-gegenstaende"],
      ["table", "ui-grid"],
      ["features", "ui-sparkle"],
      ["choices", "ui-list"],
      ["spellcasting", "nav-zauber"],
      ["multiclass", "ui-users"],
      ["text", "orig-beschreibung"],
      ["links", "orig-verknuepfung"],
    ] as const
  ).map(([id, icon]) => ({
    id,
    icon,
    // i18n-dynamic: classes.editor.sectionsNav.*
    label: t(`classes.editor.sectionsNav.${id}`),
    description: t(`classes.editor.sectionsNav.${id}Hint`),
  }))), historySection.value]);
const list = computed(() => ({ name: "campaign-classes", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (classId.value ? { name: "campaign-classes-class", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("classes.toast.saved", { name: stored.name }));
    if (!classId.value) {
      await router.replace({ name: "campaign-classes-edit", params: { ...route.params, class: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  // Show the first section with a marked field, then the field itself.
  const first = (Object.keys(FIELD_SECTIONS) as ClassErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
const format = useClassFormat();
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="classId ? (item?.name ?? t('classes.editor.titleEdit')) : t('classes.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="item?.status"
    :summary="item?.summary"
    icon="nav-klassen"
    :save-label="t('classes.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!classId || !!item)"
    @save="save"
  >
    <template
      v-if="item && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="item.assetId"
        icon="nav-klassen"
      />
    </template>
    <template
      v-if="item"
      #facts
    >
      <span class="text-[0.9375rem] text-ink-2">{{ `${t("classes.dialog.hitDie")} ${format.hitDie(item.hitDie)} · ${format.primaryAbilities(item.primaryAbilities)}` }}</span>
      <Badge
        v-if="item.spellcasting && item.spellcasting.castingType !== 'NONE'"
        :tone="CASTING_TONE[item.spellcasting.castingType]"
        icon="ui-sparkle"
      >
        {{ format.casting(item.spellcasting.castingType) }}
      </Badge>
    </template>
    <template
      v-if="item"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="item.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="classId && loaded.isPending.value"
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
        v-else-if="classId && (loaded.isError.value || !item)"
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
            v-if="item"
            :campaign-id="campaignId"
            :asset-id="item.assetId"
            :default-alt="item.name"
          />
          <InfoNote v-else>
            {{ t("classes.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="item"
            :campaign-id="campaignId"
            :asset-id="item.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("classes.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="item && campaignId"
            :campaign-id="campaignId"
            :asset-id="item.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <ClassProficienciesSection
          v-else-if="current === 'proficiencies'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <ClassEquipmentSection
          v-else-if="current === 'equipment'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <ClassTableSection
          v-else-if="current === 'table'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <ClassFeaturesSection
          v-else-if="current === 'features'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <ClassChoicesSection
          v-else-if="current === 'choices'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <ClassSpellcastingSection
          v-else-if="current === 'spellcasting'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <ClassMulticlassSection
          v-else-if="current === 'multiclass'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <ClassFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'text' ? 'text' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

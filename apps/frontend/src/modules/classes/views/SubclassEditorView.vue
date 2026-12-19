<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own subclasses in the content window, opened from the
 * overview of its class (`…/:class/unterklassen/neu`, `…/:class/unterklassen/:subclass/bearbeiten`).
 * Sections:
 * basics, the cover picture, the table's own columns, features by level, choices, spellcasting
 * (only for a class that doesn't cast itself), granted spells, description and links. Levels run
 * from the class's subclass level to its highest level.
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
import type { FullSubclass } from "../api";
import ClassChoicesSection from "../components/ClassChoicesSection.vue";
import ClassFeaturesSection from "../components/ClassFeaturesSection.vue";
import ClassSpellcastingSection from "../components/ClassSpellcastingSection.vue";
import ClassTableSection from "../components/ClassTableSection.vue";
import SubclassFields from "../components/SubclassFields.vue";
import SubclassSpellsSection from "../components/SubclassSpellsSection.vue";
import { classQuery, editableSubclassQuery } from "../queries";
import {
  SUBCLASS_FIELD_SECTIONS,
  type SubclassClass,
  type SubclassErrorField,
  type SubclassSection,
  useSubclassEditing,
} from "../subclassEditing";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId } = useCurrentCampaign();

const idOf = (param: unknown) => (typeof param === "string" ? (parseRefSegment(param)?.id ?? null) : null);
const classId = computed(() => idOf(route.params.class));
const subclassId = computed(() => idOf(route.params.subclass));

const classLoaded = useCampaignQuery(
  campaignId,
  (id) => classQuery(id, classId.value ?? ""),
  () => !!classId.value,
);
const subclassLoaded = useCampaignQuery(
  campaignId,
  (id) => editableSubclassQuery(id, subclassId.value ?? ""),
  () => !!subclassId.value,
);
const base = computed<SubclassClass | null>(() => {
  const it = classLoaded.data.value;
  if (it?.view !== "FULL") return null;
  return {
    id: it.id,
    name: it.name,
    maximumLevel: it.maximumLevel,
    selectionLevel: it.subclassSelectionLevel,
    casts: !!it.spellcasting && it.spellcasting.castingType !== "NONE",
  };
});
const item = computed<FullSubclass | null>(() =>
  subclassId.value && subclassLoaded.data.value?.view === "FULL" ? (subclassLoaded.data.value as FullSubclass) : null,
);
const editing = useSubclassEditing({ campaignId, base, item, key: () => `${classId.value}:${subclassId.value ?? "new"}` });

const loading = computed(() => classLoaded.isPending.value || (!!subclassId.value && subclassLoaded.isPending.value));
const failed = computed(() => classLoaded.isError.value || subclassLoaded.isError.value || !base.value || (!!subclassId.value && !item.value));
const loadError = computed(() => classLoaded.error.value ?? subclassLoaded.error.value);
/** A class casting itself leaves the subclass no spellcasting of its own (unless one is stored, to be removed). */
const ownCasting = computed(() => !base.value?.casts || editing.form.casting.castingType !== "NONE");

const section = ref<SubclassSection>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...((
    [
      ["basics", "orig-info"],
      ["picture", "ui-image"],
      ["table", "ui-grid"],
      ["features", "ui-sparkle"],
      ["choices", "ui-list"],
      ["spellcasting", "nav-zauber"],
      ["spells", "nav-zauber"],
      ["text", "orig-beschreibung"],
      ["links", "orig-verknuepfung"],
    ] as const
  ).map(([id, icon]) => ({
    id,
    icon,
    // i18n-dynamic: classes.subclasses.editor.sectionsNav.*
    label: t(`classes.subclasses.editor.sectionsNav.${id}`),
    description: t(`classes.subclasses.editor.sectionsNav.${id}Hint`),
  }))), historySection.value]);
/** Back to the class dialog. */
const list = computed(() => ({ name: "campaign-classes", params: { campaign: route.params.campaign }, query: route.query }));
/** The class the subclass belongs to: the window's first tab. */
const overview = computed(() => ({
  name: "campaign-classes-class",
  params: { campaign: route.params.campaign, class: route.params.class },
  query: route.query,
}));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("classes.subclasses.toast.saved", { name: stored.name }));
    if (!subclassId.value) {
      await router.replace({ name: "campaign-classes-subclass-edit", params: { ...route.params, subclass: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = (Object.keys(SUBCLASS_FIELD_SECTIONS) as SubclassErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = SUBCLASS_FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
const format = useClassFormat();
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :view-to="overview"
    :view-label="base?.name"
    :title="subclassId ? (item?.name ?? t('classes.subclasses.editor.titleEdit')) : t('classes.subclasses.editor.titleNew', { name: base?.name ?? '' })"
    :sections="sections"
    :status="item?.status"
    :summary="item?.summary"
    icon="nav-klassen"
    :save-label="t('classes.subclasses.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && !loading && !failed"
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
      <span class="text-[0.9375rem] text-ink-2">{{ t("classes.subclasses.of", { name: base?.name ?? "", level: item.selectionLevel }) }}</span>
      <Badge
        v-if="item.spellcasting"
        tone="blue"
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
        v-else-if="failed || !base"
        tone="danger"
      >
        {{ t(errorMessageKey(loadError)) }}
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
            {{ t("classes.subclasses.editor.pictureAfterSave") }}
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
            {{ t("classes.subclasses.editor.linksAfterSave") }}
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
        <ClassTableSection
          v-else-if="current === 'table'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :first-level="base.selectionLevel"
        />
        <ClassFeaturesSection
          v-else-if="current === 'features'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :first-level="base.selectionLevel"
        />
        <ClassChoicesSection
          v-else-if="current === 'choices'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
          :first-level="base.selectionLevel"
        />
        <template v-else-if="current === 'spellcasting'">
          <ClassSpellcastingSection
            v-if="ownCasting"
            v-model:form="editing.form"
            :campaign-id="campaignId"
            :errors="editing.errors"
            :part-errors="editing.partErrors"
            :first-level="base.selectionLevel"
            :kinds="['FULL', 'HALF', 'THIRD', 'PACT']"
          />
          <InfoNote v-else>
            {{ t("classes.subclasses.editor.classCasts", { name: base.name }) }}
          </InfoNote>
        </template>
        <SubclassSpellsSection
          v-else-if="current === 'spells'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <SubclassFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :base="base"
          :part="current === 'text' ? 'text' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

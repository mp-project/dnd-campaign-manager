<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own items in the content window (child route of the
 * list: `…/neu`, `…/:item/bearbeiten`). Sections: basics, the values
 * of the category, magic, description and links, and the cover picture (saved at once, once the item
 * exists). Effects, granted features and spells and recharge follow.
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
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import ItemBadges from "../components/ItemBadges.vue";
import type { FullItem } from "../api";
import ItemEffectsSection from "../components/ItemEffectsSection.vue";
import ItemFields from "../components/ItemFields.vue";
import { FIELD_SECTIONS, type ItemErrorField, useItemEditing } from "../itemEditing";
import { editableItemQuery } from "../queries";
import { ITEM_CATEGORY_LOOK } from "../model";

type Section = "basics" | "picture" | "properties" | "effects" | "text" | "links" | "history";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const itemId = computed(() => (typeof route.params.item === "string" ? (parseRefSegment(route.params.item)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableItemQuery(id, itemId.value ?? ""),
  () => !!itemId.value,
);
const item = computed<FullItem | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));

const editing = useItemEditing({
  campaignId,
  item,
  key: () => itemId.value,
  library: () => (campaign.value?.kind === "LIBRARY" ? { rulesetIds: [campaign.value.rulesetId] } : null),
});

const section = ref<Section>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...([
  { id: "basics", label: t("items.editor.sections.basics"), icon: "orig-info" as const, description: t("items.editor.sections.basicsHint") },
  { id: "picture", label: t("items.editor.sections.picture"), icon: "ui-image" as const, description: t("items.editor.sections.pictureHint") },
  { id: "properties", label: t("items.editor.sections.properties"), icon: "ui-sort-lines" as const, description: t("items.editor.sections.propertiesHint") },
  { id: "effects", label: t("items.editor.sections.effects"), icon: "ui-sparkle" as const, description: t("items.editor.sections.effectsHint") },
  { id: "text", label: t("items.editor.sections.text"), icon: "orig-beschreibung" as const, description: t("items.editor.sections.textHint") },
  { id: "links", label: t("items.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("items.editor.sections.linksHint") },
]), historySection.value]);
const list = computed(() => ({ name: "campaign-items", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (itemId.value ? { name: "campaign-items-item", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("items.toast.saved", { name: stored.name }));
    if (!itemId.value) {
      await router.replace({ name: "campaign-items-edit", params: { ...route.params, item: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  // Show the first section with a marked field, then the field itself.
  const first = (Object.keys(FIELD_SECTIONS) as ItemErrorField[]).find((field) => editing.errors[field]);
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
    :title="itemId ? (item?.name ?? t('items.editor.titleEdit')) : t('items.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="item?.status"
    :summary="item?.summary"
    icon="nav-gegenstaende"
    :save-label="t('items.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!itemId || !!item)"
    @save="save"
  >
    <template
      v-if="item && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="item.assetId"
        :icon="ITEM_CATEGORY_LOOK[item.category].icon"
      />
    </template>
    <template
      v-if="item"
      #facts
    >
      <span class="eyebrow text-gold">{{ t(`items.categories.${item.category}`) }}</span>
      <ItemBadges :entry="item" />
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
        v-if="itemId && loaded.isPending.value"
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
        v-else-if="itemId && (loaded.isError.value || !item)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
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
        <template v-if="current === 'picture'">
          <CoverPicker
            v-if="item && campaignId"
            :campaign-id="campaignId"
            :asset-id="item.assetId"
            :default-alt="item.name"
          />
          <InfoNote v-else>
            {{ t("items.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <ItemEffectsSection
          v-else-if="current === 'effects' && campaignId"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part-errors="editing.partErrors"
        />
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="item && campaignId"
            :campaign-id="campaignId"
            :asset-id="item.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("items.editor.linksAfterSave") }}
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
        <ItemFields
          v-else
          v-model:form="editing.form"
          :campaign-id="campaignId ?? ''"
          :errors="editing.errors"
          :part="(current as 'basics' | 'properties' | 'text') ?? 'basics'"
          :stored-category="item?.category ?? null"
          :part-errors="editing.partErrors"
          :library="campaign?.kind === 'LIBRARY'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

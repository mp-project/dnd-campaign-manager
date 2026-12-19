<script setup lang="ts">
/**
 * Creating and changing one of the campaign's own spell lists in the content window (child route of
 * the lists tab: `…/listen/neu`, `…/listen/:list/bearbeiten`).
 * Sections: basics, spells, description and links (once the list exists).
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

import type { FullSpellList } from "../api";
import SpellListEntriesField from "../components/SpellListEntriesField.vue";
import SpellListFields from "../components/SpellListFields.vue";
import { editableSpellListQuery } from "../queries";
import { LIST_FIELD_SECTIONS, type SpellListErrorField, useSpellListEditing } from "../spellListEditing";

type Section = "basics" | "spells" | "text" | "links" | "history";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const listId = computed(() => (typeof route.params.list === "string" ? (parseRefSegment(route.params.list)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableSpellListQuery(id, listId.value ?? ""),
  () => !!listId.value,
);
const list = computed<FullSpellList | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));
const editing = useSpellListEditing({ campaignId, list, key: () => listId.value });

const section = ref<Section>("basics");
const historySection = useHistorySection();
const sections = computed(() => [...([
  { id: "basics", label: t("spells.editor.sectionsNav.basics"), icon: "orig-info" as const, description: t("spells.lists.sections.basicsHint") },
  { id: "spells", label: t("spells.lists.sections.spells"), icon: "nav-zauber" as const, description: t("spells.lists.sections.spellsHint") },
  { id: "text", label: t("spells.editor.description"), icon: "orig-beschreibung" as const, description: t("spells.lists.sections.textHint") },
  { id: "links", label: t("spells.editor.sectionsNav.links"), icon: "orig-verknuepfung" as const, description: t("spells.editor.sectionsNav.linksHint") },
]), historySection.value]);
const back = computed(() => ({ name: "campaign-spell-lists", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (listId.value ? { name: "campaign-spell-lists-list", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("spells.toast.saved", { name: stored.name }));
    if (!listId.value) {
      await router.replace({ name: "campaign-spell-lists-edit", params: { ...route.params, list: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = (Object.keys(LIST_FIELD_SECTIONS) as SpellListErrorField[]).find((field) => editing.errors[field]);
  if (first) {
    section.value = LIST_FIELD_SECTIONS[first];
    void focusFirstInvalid();
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="listId ? (list?.name ?? t('spells.lists.titleEdit')) : t('spells.lists.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="list?.status"
    icon="orig-buch"
    :save-label="t('spells.lists.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!listId || !!list)"
    @save="save"
  >
    <template
      v-if="list"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="list.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="listId && loaded.isPending.value"
        loading
      >
        <template #skeleton>
          <FormSkeleton
            bare
            no-footer
            :fields="4"
          />
        </template>
      </SkeletonSwitch>
      <InfoNote
        v-else-if="listId && (loaded.isError.value || !list)"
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
        <template v-if="current === 'links'">
          <LinkedContent
            v-if="list && campaignId"
            :campaign-id="campaignId"
            :asset-id="list.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("spells.lists.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="list && campaignId"
            :campaign-id="campaignId"
            :asset-id="list.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <SpellListEntriesField
          v-else-if="current === 'spells' && campaignId"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <SpellListFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'text' ? 'text' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

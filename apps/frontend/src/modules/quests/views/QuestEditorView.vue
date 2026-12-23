<script setup lang="ts">
/**
 * Creating and changing a quest in the content window (child route of the list: `…/quests/neu`,
 * `…/quests/:quest/bearbeiten`). Sections: basics with repetition, who
 * sees it (its share), giver/hand-in/place, goals, prerequisites, items, reward, texts, links and
 * history (the last two once it exists). State and run change in the quest's view.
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
import { membersQuery } from "@/modules/campaign-memberships/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import ShareAudienceField from "@/modules/content-shares/components/ShareAudienceField.vue";
import { contentSharesQuery } from "@/modules/content-shares/queries";
import ContentTranslationButton from "@/modules/import-export/components/ContentTranslationButton.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import GalleryPicker from "@/modules/media/components/GalleryPicker.vue";
import { useHistorySection } from "@/modules/history/section";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import QuestBadges from "../components/QuestBadges.vue";
import type { FullQuest } from "../api";
import QuestFields from "../components/QuestFields.vue";
import QuestGoalsField from "../components/QuestGoalsField.vue";
import QuestItemsField from "../components/QuestItemsField.vue";
import QuestPrerequisitesField from "../components/QuestPrerequisitesField.vue";
import QuestRewardsField from "../components/QuestRewardsField.vue";
import { sectionOf, useQuestEditing } from "../questEditing";
import { editableQuestQuery } from "../queries";

type Section =
  | "basics"
  | "visibility"
  | "parties"
  | "goals"
  | "prerequisites"
  | "items"
  | "rewards"
  | "texts"
  | "picture"
  | "links"
  | "history";

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const questId = computed(() => (typeof route.params.quest === "string" ? (parseRefSegment(route.params.quest)?.id ?? null) : null));
const loaded = useCampaignQuery(campaignId, (id) => editableQuestQuery(id, questId.value ?? ""), () => !!questId.value);
const quest = computed<FullQuest | null>(() => loaded.data.value ?? null);
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id));
const share = computed(() => (quest.value ? (shares.data.value?.get(quest.value.assetId) ?? null) : null));
const members = useCampaignQuery(campaignId, membersQuery);
const players = computed(() =>
  (members.data.value?.data ?? [])
    .filter((member) => member.role === "PLAYER" && (!("status" in member) || member.status === "ACTIVE"))
    .map((member) => ({ id: member.id, name: member.displayName })),
);

const editing = useQuestEditing({ campaignId, quest, share, key: () => questId.value ?? "new" });

const section = ref<Section>("basics");
const historySection = useHistorySection();
// The library keeps no players: nothing of it is shared.
const sections = computed(() => [
  { id: "basics", label: t("quests.editor.sections.basics"), icon: "orig-info" as const, description: t("quests.editor.sections.basicsHint") },
  { id: "visibility", label: t("quests.editor.sections.visibility"), icon: "ui-eye" as const, description: t("quests.editor.sections.visibilityHint") },
  { id: "parties", label: t("quests.editor.sections.parties"), icon: "ui-user" as const, description: t("quests.editor.sections.partiesHint") },
  { id: "goals", label: t("quests.editor.sections.goals"), icon: "ui-target" as const, description: t("quests.editor.sections.goalsHint") },
  {
    id: "prerequisites",
    label: t("quests.editor.sections.prerequisites"),
    icon: "ui-list" as const,
    description: t("quests.editor.sections.prerequisitesHint"),
  },
  { id: "items", label: t("quests.editor.sections.items"), icon: "nav-gegenstaende" as const, description: t("quests.editor.sections.itemsHint") },
  { id: "rewards", label: t("quests.editor.sections.rewards"), icon: "orig-truhe" as const, description: t("quests.editor.sections.rewardsHint") },
  { id: "texts", label: t("quests.editor.sections.texts"), icon: "orig-beschreibung" as const, description: t("quests.editor.sections.textsHint") },
  { id: "picture", label: t("quests.editor.sections.picture"), icon: "ui-image" as const, description: t("quests.editor.sections.pictureHint") },
  { id: "links", label: t("quests.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("quests.editor.sections.linksHint") },
  historySection.value,
].filter((section) => section.id !== "visibility" || !inLibrary()));
const back = computed(() => ({ name: "campaign-quests", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (questId.value ? { name: "campaign-quests-quest", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("quests.toast.saved", { name: stored.name }));
    if (editing.shareFailure.value) {
      toast.show(t("quests.toast.shareFailed", { reason: editing.shareFailure.value }), { tone: "danger" });
    }
    if (!questId.value) {
      await router.replace({ name: "campaign-quests-edit", params: { ...route.params, quest: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = Object.keys(editing.errors)[0];
  if (first) {
    section.value = sectionOf(first);
    void focusFirstInvalid();
  }
}

const ready = computed(() => !campaign.value?.readOnly && (!questId.value || !!quest.value));
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="questId ? (quest?.name ?? t('quests.editor.titleEdit')) : t('quests.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="quest?.status"
    :summary="quest?.summary"
    icon="nav-quests"
    :save-label="t('quests.editor.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="quest && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="quest.assetId"
        icon="nav-quests"
      />
    </template>
    <template
      v-if="quest"
      #facts
    >
      <QuestBadges :entry="quest" />
    </template>
    <template
      v-if="quest"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="quest.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="questId && loaded.isPending.value"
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
        v-else-if="questId && (loaded.isError.value || !quest)"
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
          <template v-if="quest">
            <CoverPicker
              :campaign-id="campaignId"
              :asset-id="quest.assetId"
              :default-alt="quest.name"
            />
            <section class="mt-6 flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("media.gallery.title") }}
              </h3>
              <GalleryPicker
                :campaign-id="campaignId"
                :asset-id="quest.assetId"
                :default-alt="quest.name"
              />
            </section>
          </template>
          <InfoNote v-else>
            {{ t("quests.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="quest"
            :campaign-id="campaignId"
            :asset-id="quest.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("quests.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="quest"
            :campaign-id="campaignId"
            :asset-id="quest.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <ShareAudienceField
          v-else-if="current === 'visibility'"
          v-model:audience="editing.form.audience"
          v-model:recipients="editing.form.recipientMemberIds"
          name="quest-audience"
          :legend="t('quests.editor.audienceLabel')"
          :note="t('quests.editor.audienceNote')"
          :players="players"
          :error="editing.errors.recipientMemberIds ?? ''"
          :draft="editing.form.status === 'DRAFT'"
        />
        <QuestGoalsField
          v-else-if="current === 'goals'"
          v-model:form="editing.form"
          :errors="editing.errors"
        />
        <QuestPrerequisitesField
          v-else-if="current === 'prerequisites'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :quest-asset-id="quest?.assetId ?? null"
        />
        <QuestItemsField
          v-else-if="current === 'items'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <QuestRewardsField
          v-else-if="current === 'rewards'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <QuestFields
          v-else
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part="current === 'parties' || current === 'texts' ? current : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

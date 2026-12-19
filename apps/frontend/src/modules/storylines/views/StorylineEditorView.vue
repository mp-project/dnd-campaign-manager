<script setup lang="ts">
/**
 * Creating and changing a storyline in the content window (child route of the list:
 * `…/storylines/neu`, `…/storylines/:storyline/bearbeiten`). Sections: basics, acts, routes, the ways
 * between its scenes (once it has scenes), texts, links and history. A new storyline opens its
 * dialog after saving, where its scenes are added; editing closes back where it was opened from.
 */
import { parseRefSegment } from "@dnd/contracts";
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
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import MusicFields from "@/modules/audio/components/MusicFields.vue";

import StorylineBadges from "../components/StorylineBadges.vue";
import type { Storyline } from "../api";
import StorylineActsField from "../components/StorylineActsField.vue";
import StorylineConnectionsField from "../components/StorylineConnectionsField.vue";
import StorylineFields from "../components/StorylineFields.vue";
import StorylineRoutesField from "../components/StorylineRoutesField.vue";
import { editableStorylineQuery } from "../queries";
import { storylinesRoutes } from "../routes";
import { storylineSectionOf, useStorylineEditing } from "../storylineEditing";

type Section = "basics" | "acts" | "routes" | "connections" | "texts" | "music" | "links" | "history";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const storylineId = computed(() => (typeof route.params.storyline === "string" ? (parseRefSegment(route.params.storyline)?.id ?? null) : null));
const loaded = useCampaignQuery(campaignId, (id) => editableStorylineQuery(id, storylineId.value ?? ""), () => !!storylineId.value);
const storyline = computed<Storyline | null>(() => (storylineId.value ? (loaded.data.value ?? null) : null));

const editing = useStorylineEditing({ campaignId, storyline, key: () => storylineId.value ?? "new" });

const section = ref<Section>("basics");
const historySection = useHistorySection();
const sections = computed(() => [
  { id: "basics", label: t("storylines.editor.sections.basics"), icon: "orig-info" as const, description: t("storylines.editor.sections.basicsHint") },
  { id: "acts", label: t("storylines.editor.sections.acts"), icon: "orig-ebenen" as const, description: t("storylines.editor.sections.actsHint") },
  { id: "routes", label: t("storylines.editor.sections.routes"), icon: "orig-quest-kompass" as const, description: t("storylines.editor.sections.routesHint") },
  {
    id: "connections",
    label: t("storylines.editor.sections.connections"),
    icon: "orig-verknuepfung" as const,
    description: t("storylines.editor.sections.connectionsHint"),
  },
  { id: "texts", label: t("storylines.editor.sections.texts"), icon: "orig-beschreibung" as const, description: t("storylines.editor.sections.textsHint") },
  { id: "music", label: t("audio.music.section"), icon: "ui-music" as const, description: t("audio.music.storylineHint") },
  { id: "links", label: t("storylines.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("storylines.editor.sections.linksHint") },
  historySection.value,
]);

const routes = computed(() => storylinesRoutes(segment.value ?? "", route.query));
const back = computed(() => routes.value.list());
const overview = computed(() => (storylineId.value ? routes.value.storyline(storylineId.value) : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("storylines.toast.saved", { name: stored.name }));
    // A new storyline opens its overview, where its first scene is added.
    if (!storylineId.value) await router.replace(routes.value.storyline(stored.id));
    return;
  }
  const first = Object.keys(editing.errors)[0];
  if (first) {
    section.value = storylineSectionOf(first);
    void focusFirstInvalid();
  }
}

const archived = computed(() => storyline.value?.status === "ARCHIVED");
const ready = computed(() => !campaign.value?.readOnly && !archived.value && (!storylineId.value || !!storyline.value));
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :view-to="overview"
    :title="storylineId ? (storyline?.name ?? t('storylines.editor.titleEdit')) : t('storylines.editor.titleNew')"
    :sections="sections"
    :status="storyline?.status"
    :summary="storyline?.summary"
    icon="nav-storylines"
    :save-label="t('storylines.editor.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="storyline"
      #facts
    >
      <StorylineBadges :entry="storyline" />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="storylineId && loaded.isPending.value"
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
        v-else-if="storylineId && (loaded.isError.value || !storyline)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <InfoNote v-else-if="archived">
        {{ t("storylines.editor.archived") }}
      </InfoNote>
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
        <template v-if="current === 'links'">
          <LinkedContent
            v-if="storyline"
            :campaign-id="campaignId"
            :asset-id="storyline.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("storylines.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="storyline"
            :campaign-id="campaignId"
            :asset-id="storyline.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <StorylineActsField
          v-else-if="current === 'acts'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :sections="storyline?.sections ?? []"
        />
        <MusicFields
          v-else-if="current === 'music' && campaignId"
          v-model:playlist="editing.form.playlistAssetId"
          :campaign-id="campaignId"
          has-playlist
          :sounds-max="0"
          playlist-name="playlistAssetId"
          :playlist-hint="t('audio.music.storylinePlaylistHint')"
          :errors="{ playlist: editing.errors.playlistAssetId }"
        />
        <StorylineRoutesField
          v-else-if="current === 'routes'"
          v-model:form="editing.form"
          :errors="editing.errors"
        />
        <template v-else-if="current === 'connections'">
          <StorylineConnectionsField
            v-if="storyline"
            v-model:form="editing.form"
            :errors="editing.errors"
            :storyline="storyline"
            :campaign-id="campaignId"
          />
          <InfoNote v-else>
            {{ t("storylines.editor.connectionsAfterSave") }}
          </InfoNote>
        </template>
        <StorylineFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="current === 'texts' ? 'texts' : 'basics'"
          :is-new="!storylineId"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

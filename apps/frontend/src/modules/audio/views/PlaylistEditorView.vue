<script setup lang="ts">
/**
 * Creating and changing a playlist in the editor drawer (child routes of the playlists tab:
 * `…/musik/neu`, `…/musik/:playlist/bearbeiten`). Sections: basics, tracks (saved at once, so only
 * once the playlist exists: a new playlist opens its editor at the tracks after saving), links and
 * history. `?abschnitt=titel` opens the tracks.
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
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";

import MusicUsages from "../components/MusicUsages.vue";
import PlaylistFields from "../components/PlaylistFields.vue";
import TrackListField from "../components/TrackListField.vue";
import { usePlaylistEditing } from "../editing";
import { editablePlaylistQuery } from "../queries";

type Section = "usages" | "basics" | "tracks" | "links" | "history";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const playlistId = computed(() => (typeof route.params.playlist === "string" ? (parseRefSegment(route.params.playlist)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editablePlaylistQuery(id, playlistId.value ?? ""),
  () => !!playlistId.value,
);
const playlist = computed(() => loaded.data.value ?? null);
const editing = usePlaylistEditing({ campaignId, playlist, key: () => playlistId.value });

const section = ref<Section>(route.query.abschnitt === "titel" ? "tracks" : "basics");
const historySection = useHistorySection();
const sections = computed(() => [
  { id: "basics", label: t("audio.editor.sections.basics"), icon: "orig-info" as const, description: t("audio.editor.sections.playlistBasicsHint") },
  { id: "tracks", label: t("audio.editor.sections.tracks"), icon: "ui-music" as const, description: t("audio.editor.sections.tracksHint") },
  { id: "usages", label: t("audio.editor.sections.usages"), icon: "ui-link" as const, description: t("audio.editor.sections.usagesHint") },
  { id: "links", label: t("audio.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("audio.editor.sections.linksHint") },
  historySection.value,
]);
const back = computed(() => ({ name: "campaign-audio", params: { campaign: segment.value ?? "" } }));

async function save(): Promise<void> {
  const created = !playlist.value;
  const stored = await editing.save();
  if (stored) {
    toast.show(t("audio.toast.playlistSaved", { name: stored.name }));
    if (created) {
      // The tracks need the stored playlist: continue right there.
      await router.replace({
        name: "campaign-audio-playlist-edit",
        params: { campaign: segment.value ?? "", playlist: toRefSegment(stored.id) },
        query: { abschnitt: "titel" },
      });
      return;
    }
    await router.push(back.value);
    return;
  }
  if (editing.errors.name || editing.errors.summary) {
    section.value = "basics";
    void focusFirstInvalid();
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="playlistId ? t('audio.editor.playlistEdit') : t('audio.editor.playlistNew')"
    :sections="sections"
    :status="playlist?.status"
    icon="ui-music"
    :save-label="t('audio.editor.playlistSave')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!playlistId || !!playlist)"
    @save="save"
  >
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="playlistId && loaded.isPending.value"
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
        v-else-if="playlistId && (loaded.isError.value || !playlist)"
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
        <template v-if="current === 'tracks'">
          <TrackListField
            v-if="playlist && campaignId"
            :campaign-id="campaignId"
            :asset-id="playlist.assetId"
            :tracks="playlist.tracks"
          />
          <InfoNote v-else>
            {{ t("audio.editor.tracksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'usages'">
          <MusicUsages
            v-if="playlist && campaignId"
            :id="playlist.id"
            :campaign-id="campaignId"
            kind="playlist"
          />
          <InfoNote v-else>
            {{ t("audio.editor.usagesAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="playlist && campaignId"
            :campaign-id="campaignId"
            :asset-id="playlist.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("audio.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="playlist && campaignId"
            :campaign-id="campaignId"
            :asset-id="playlist.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <PlaylistFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

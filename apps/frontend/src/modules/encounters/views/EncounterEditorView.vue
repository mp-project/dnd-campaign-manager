<script setup lang="ts">
/**
 * Creating and changing an encounter in the content window (child route of the list:
 * `…/encounter/neu`, `…/encounter/:encounter/bearbeiten`). Sections:
 * basics, who sees it (its share), place and trigger, opponents with the group and difficulty,
 * persons, course (phases and checks), the battle map (picture and grid), reward, texts, picture,
 * links and history (pictures, links and history once it exists). State and outcome change in the encounter's view.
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
import { useHistorySection } from "@/modules/history/section";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import GalleryPicker from "@/modules/media/components/GalleryPicker.vue";
import MusicFields from "@/modules/audio/components/MusicFields.vue";
import { ENCOUNTER_SOUNDS_MAX } from "@/modules/audio/musicFields";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import EncounterBadges from "../components/EncounterBadges.vue";
import type { FullEncounter } from "../api";
import BattlemapPlanner from "../components/BattlemapPlanner.vue";
import EncounterCourseField from "../components/EncounterCourseField.vue";
import EncounterFields from "../components/EncounterFields.vue";
import EncounterOpponentsField from "../components/EncounterOpponentsField.vue";
import EncounterPersonsField from "../components/EncounterPersonsField.vue";
import EncounterRewardsField from "../components/EncounterRewardsField.vue";
import { sectionOf, useEncounterEditing } from "../encounterEditing";
import { editableEncounterQuery } from "../queries";
import { ENCOUNTER_TYPE_LOOK } from "../model";

type Section =
  | "basics"
  | "visibility"
  | "setting"
  | "opponents"
  | "persons"
  | "course"
  | "battlemap"
  | "music"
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

const encounterId = computed(() => (typeof route.params.encounter === "string" ? (parseRefSegment(route.params.encounter)?.id ?? null) : null));
const loaded = useCampaignQuery(campaignId, (id) => editableEncounterQuery(id, encounterId.value ?? ""), () => !!encounterId.value);
const encounter = computed<FullEncounter | null>(() => loaded.data.value ?? null);
const shares = useCampaignQuery(campaignId, (id) => contentSharesQuery(id));
const share = computed(() => (encounter.value ? (shares.data.value?.get(encounter.value.assetId) ?? null) : null));
const members = useCampaignQuery(campaignId, membersQuery);
const players = computed(() =>
  (members.data.value?.data ?? [])
    .filter((member) => member.role === "PLAYER" && (!("status" in member) || member.status === "ACTIVE"))
    .map((member) => ({ id: member.id, name: member.displayName })),
);

const editing = useEncounterEditing({ campaignId, encounter, share, key: () => encounterId.value ?? "new" });

const section = ref<Section>("basics");
const historySection = useHistorySection();
// The library keeps no players: nothing of it is shared.
const sections = computed(() => [
  { id: "basics", label: t("encounters.editor.sections.basics"), icon: "orig-info" as const, description: t("encounters.editor.sections.basicsHint") },
  {
    id: "visibility",
    label: t("encounters.editor.sections.visibility"),
    icon: "ui-eye" as const,
    description: t("encounters.editor.sections.visibilityHint"),
  },
  { id: "setting", label: t("encounters.editor.sections.setting"), icon: "nav-orte" as const, description: t("encounters.editor.sections.settingHint") },
  {
    id: "opponents",
    label: t("encounters.editor.sections.opponents"),
    icon: "nav-monster" as const,
    description: t("encounters.editor.sections.opponentsHint"),
  },
  { id: "persons", label: t("encounters.editor.sections.persons"), icon: "ui-user" as const, description: t("encounters.editor.sections.personsHint") },
  { id: "course", label: t("encounters.editor.sections.course"), icon: "ui-list" as const, description: t("encounters.editor.sections.courseHint") },
  {
    id: "battlemap",
    label: t("encounters.editor.sections.battlemap"),
    icon: "ui-grid" as const,
    description: t("encounters.editor.sections.battlemapHint"),
  },
  { id: "rewards", label: t("encounters.editor.sections.rewards"), icon: "orig-truhe" as const, description: t("encounters.editor.sections.rewardsHint") },
  { id: "music", label: t("audio.music.section"), icon: "ui-music" as const, description: t("audio.music.encounterHint") },
  { id: "texts", label: t("encounters.editor.sections.texts"), icon: "orig-beschreibung" as const, description: t("encounters.editor.sections.textsHint") },
  { id: "picture", label: t("encounters.editor.sections.picture"), icon: "ui-image" as const, description: t("encounters.editor.sections.pictureHint") },
  { id: "links", label: t("encounters.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("encounters.editor.sections.linksHint") },
  historySection.value,
].filter((section) => section.id !== "visibility" || !inLibrary()));
const back = computed(() => ({ name: "campaign-encounters", params: { campaign: segment.value ?? "" }, query: route.query }));
const overview = computed(() => (encounterId.value ? { name: "campaign-encounters-encounter", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("encounters.toast.saved", { name: stored.name }));
    if (editing.shareFailure.value) {
      toast.show(t("encounters.toast.shareFailed", { reason: editing.shareFailure.value }), { tone: "danger" });
    }
    if (!encounterId.value) {
      await router.replace({ name: "campaign-encounters-edit", params: { ...route.params, encounter: toRefSegment(stored.id) }, query: route.query });
    }
    return;
  }
  const first = Object.keys(editing.errors)[0];
  if (first) {
    section.value = sectionOf(first);
    void focusFirstInvalid();
  }
}

const ready = computed(() => !campaign.value?.readOnly && (!encounterId.value || !!encounter.value));
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="encounterId ? (encounter?.name ?? t('encounters.editor.titleEdit')) : t('encounters.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :status="encounter?.status"
    :summary="encounter?.summary"
    icon="nav-encounter"
    :save-label="t('encounters.editor.save')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="encounter && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="encounter.assetId"
        :icon="ENCOUNTER_TYPE_LOOK[encounter.type].icon"
      />
    </template>
    <template
      v-if="encounter"
      #facts
    >
      <EncounterBadges :entry="encounter" />
    </template>
    <template
      v-if="encounter"
      #actions
    >
      <ContentTranslationButton
        :campaign-id="campaignId"
        :asset-id="encounter.assetId"
      />
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="encounterId && loaded.isPending.value"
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
        v-else-if="encounterId && (loaded.isError.value || !encounter)"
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
          <template v-if="encounter">
            <CoverPicker
              :campaign-id="campaignId"
              :asset-id="encounter.assetId"
              :default-alt="encounter.name"
            />
            <section class="mt-6 flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("media.gallery.title") }}
              </h3>
              <GalleryPicker
                :campaign-id="campaignId"
                :asset-id="encounter.assetId"
                :default-alt="encounter.name"
              />
            </section>
          </template>
          <InfoNote v-else>
            {{ t("encounters.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="encounter"
            :campaign-id="campaignId"
            :asset-id="encounter.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("encounters.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="encounter"
            :campaign-id="campaignId"
            :asset-id="encounter.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <ShareAudienceField
          v-else-if="current === 'visibility'"
          v-model:audience="editing.form.audience"
          v-model:recipients="editing.form.recipientMemberIds"
          name="encounter-audience"
          :legend="t('encounters.editor.audienceLabel')"
          :note="t('encounters.editor.audienceNote')"
          :players="players"
          :error="editing.errors.recipientMemberIds ?? ''"
          :draft="editing.form.status === 'DRAFT'"
        />
        <EncounterOpponentsField
          v-else-if="current === 'opponents'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <MusicFields
          v-else-if="current === 'music'"
          v-model:playlist="editing.form.playlistAssetId"
          v-model:sounds="editing.form.soundAssetIds"
          :campaign-id="campaignId"
          has-playlist
          has-sounds
          :sounds-max="ENCOUNTER_SOUNDS_MAX"
          playlist-name="playlistAssetId"
          sounds-name="soundAssetIds"
          :playlist-hint="t('audio.music.encounterPlaylistHint')"
          :sounds-hint="t('audio.music.encounterSoundsHint', { max: ENCOUNTER_SOUNDS_MAX })"
          :errors="{ playlist: editing.errors.playlistAssetId, sounds: editing.errors.soundAssetIds }"
        />
        <EncounterPersonsField
          v-else-if="current === 'persons'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <BattlemapPlanner
          v-else-if="current === 'battlemap'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :asset-id="encounter?.assetId ?? null"
          :name="editing.form.name || encounter?.name || ''"
        />
        <EncounterCourseField
          v-else-if="current === 'course'"
          v-model:form="editing.form"
          :errors="editing.errors"
        />
        <EncounterRewardsField
          v-else-if="current === 'rewards'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <EncounterFields
          v-else
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :part="current === 'setting' || current === 'texts' ? current : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

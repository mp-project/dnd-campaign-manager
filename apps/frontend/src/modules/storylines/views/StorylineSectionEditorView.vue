<script setup lang="ts">
/**
 * Creating and changing a scene in the content window (child route of the list:
 * `…/:storyline/szenen/neu?akt=<act>`, `…/:storyline/szenen/:section/bearbeiten`, and the same over the
 * canvas below `…/board` and `…/fokus`, `neuIn=<act>` naming a new scene's act there). Sections:
 * basics (kind, act, place), outcomes, effects, steps, texts, variants, picture, links and history. A new storyline's first
 * scene starts as its start. Saving keeps the editor open (over the canvas: back to it, the scene
 * selected), closing goes back where it was opened
 * from; the ways between scenes are edited at the storyline.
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
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import GalleryPicker from "@/modules/media/components/GalleryPicker.vue";
import { useHistorySection } from "@/modules/history/section";
import MusicFields from "@/modules/audio/components/MusicFields.vue";
import { AMBIENCE_MAX } from "@/modules/audio/musicFields";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";
import Badge from "@/components/base/Badge.vue";

import type { Storyline, StorylineSection } from "../api";
import SectionFields from "../components/SectionFields.vue";
import SectionOutcomesField from "../components/SectionOutcomesField.vue";
import SectionEffectsField from "../components/SectionEffectsField.vue";
import SectionStepsField from "../components/SectionStepsField.vue";
import SectionVariantsField from "../components/SectionVariantsField.vue";
import { storylineQuery, editableStorylineSectionQuery } from "../queries";
import { canvasPageOf, storylinesRoutes } from "../routes";
import { blankSectionForm, sectionSectionOf, useSectionEditing, waysFrom } from "../sectionEditing";
import { sectionLookOf } from "../model";

type Section = "basics" | "outcomes" | "effects" | "steps" | "texts" | "variants" | "music" | "links" | "history";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const idOf = (value: unknown) => (typeof value === "string" ? (parseRefSegment(value)?.id ?? null) : null);
const storylineId = computed(() => idOf(route.params.storyline));
const sectionId = computed(() => idOf(route.params.section));

const storylineLoaded = useCampaignQuery(campaignId, (id) => storylineQuery(id, storylineId.value ?? ""), () => !!storylineId.value);
const storyline = computed<Storyline | null>(() => storylineLoaded.data.value ?? null);
const sectionLoaded = useCampaignQuery(
  campaignId,
  (id) => editableStorylineSectionQuery(id, storylineId.value ?? "", sectionId.value ?? ""),
  () => !!storylineId.value && !!sectionId.value,
);
const section = computed<StorylineSection | null>(() => (sectionId.value ? (sectionLoaded.data.value ?? null) : null));

/** A new scene: the start while the storyline has none, in the act the link names. */
function blank() {
  const hasStart = storyline.value?.sections.some((entry) => entry.kind === "START" && entry.status !== "ARCHIVED") ?? true;
  const wanted = typeof route.query.neuIn === "string" ? route.query.neuIn : route.query.akt;
  const act = typeof wanted === "string" && storyline.value?.acts.some((entry) => entry.key === wanted) ? wanted : "";
  return blankSectionForm(hasStart ? "SCENE" : "START", act);
}

const editing = useSectionEditing({
  campaignId,
  storylineId,
  storyline,
  section,
  blank,
  // A new scene's form fills once its storyline is there (start or scene, act).
  key: () => sectionId.value ?? (storyline.value ? "new" : "loading"),
});

const usedOutcomes = computed(() => waysFrom(storyline.value, sectionId.value).outcomeKeys);

const current = ref<Section>("basics");
const historySection = useHistorySection();
const sections = computed(() => [
  { id: "basics", label: t("storylines.editor.sections.basics"), icon: "orig-info" as const, description: t("storylines.editor.sections.sceneBasicsHint") },
  {
    id: "outcomes",
    label: t("storylines.editor.sections.outcomes"),
    icon: "orig-verknuepfung" as const,
    description: t("storylines.editor.sections.outcomesHint"),
  },
  { id: "effects", label: t("storylines.editor.sections.effects"), icon: "ui-flag" as const, description: t("storylines.editor.sections.effectsHint") },
  { id: "steps", label: t("storylines.editor.sections.steps"), icon: "ui-list" as const, description: t("storylines.editor.sections.stepsHint") },
  { id: "texts", label: t("storylines.editor.sections.texts"), icon: "orig-beschreibung" as const, description: t("storylines.editor.sections.sceneTextsHint") },
  { id: "variants", label: t("storylines.editor.sections.variants"), icon: "orig-ebenen" as const, description: t("storylines.editor.sections.variantsHint") },
  { id: "music", label: t("audio.music.section"), icon: "ui-music" as const, description: t("audio.music.sceneHint") },
  { id: "picture", label: t("storylines.editor.sections.picture"), icon: "ui-image" as const, description: t("storylines.editor.sections.scenePictureHint") },
  { id: "links", label: t("storylines.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("storylines.editor.sections.linksHint") },
  historySection.value,
]);

const routes = computed(() => storylinesRoutes(segment.value ?? "", route.query));
/** Over the canvas: back to its page, the act in focus kept. */
const canvasPage = computed(() => canvasPageOf(route.name));
const canvasBack = computed(() => {
  if (!canvasPage.value) return null;
  const akt = typeof route.query.akt === "string" ? route.query.akt : null;
  return { name: canvasPage.value, params: { campaign: route.params.campaign, storyline: route.params.storyline }, query: akt ? { akt } : {} };
});
const back = computed(() => canvasBack.value ?? routes.value.list());
/** The scene itself, for a new one the storyline it goes into. */
const overview = computed(() => {
  if (canvasBack.value || !storylineId.value) return undefined;
  return sectionId.value ? routes.value.section(storylineId.value, sectionId.value) : routes.value.storyline(storylineId.value);
});

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("storylines.toast.sceneSaved", { name: stored.name }));
    if (canvasBack.value) {
      // The canvas selects the scene it gets back from the editor, so a new one shows where it lies.
      await router.push({ ...canvasBack.value, state: { canvasSelect: stored.id } });
      return;
    }
    if (!sectionId.value && storylineId.value) await router.replace(routes.value.editSection(storylineId.value, stored.id));
    return;
  }
  const first = Object.keys(editing.errors)[0];
  if (first) {
    current.value = sectionSectionOf(first);
    void focusFirstInvalid();
  }
}

const pending = computed(() => storylineLoaded.isPending.value || (!!sectionId.value && sectionLoaded.isPending.value));
const failed = computed(() => storylineLoaded.isError.value || (!!sectionId.value && (sectionLoaded.isError.value || !section.value)));
const archived = computed(() => storyline.value?.status === "ARCHIVED" || section.value?.status === "ARCHIVED");
const ready = computed(() => !campaign.value?.readOnly && !archived.value && !!storyline.value && (!sectionId.value || !!section.value));
</script>

<template>
  <EditorDrawer
    v-model="current"
    :window="!canvasBack"
    :view-to="overview"
    :view-label="sectionId ? undefined : storyline?.name"
    :title="sectionId ? (section?.name ?? t('storylines.editor.sceneTitleEdit')) : t('storylines.editor.sceneTitleNew')"
    :sections="sections"
    :status="section?.status"
    icon="nav-storylines"
    :save-label="t('storylines.editor.sceneSave')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="section && campaignId"
      #picture
    >
      <AssetPicture
        :campaign-id="campaignId"
        :asset-id="section.assetId"
        :icon="sectionLookOf(section).icon"
      />
    </template>
    <template
      v-if="section"
      #facts
    >
      <Badge
        :tone="sectionLookOf(section).tone"
        :icon="sectionLookOf(section).icon"
      >
        {{ section.kind === "END" && section.endKind ? t(`storylines.endKinds.${section.endKind}`) : t(`storylines.kinds.${section.kind}`) }}
      </Badge>
      <span class="text-[0.9375rem] text-ink-2">{{ section.storyline.name }}</span>
    </template>
    <template #default="{ section: open }">
      <SkeletonSwitch
        v-if="pending"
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
        v-else-if="failed"
        tone="danger"
      >
        {{ t(errorMessageKey(sectionLoaded.error.value ?? storylineLoaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <InfoNote v-else-if="archived">
        {{ t("storylines.editor.sceneArchived") }}
      </InfoNote>
      <template v-else-if="campaignId && storyline">
        <p class="meta mb-4">
          {{ t("storylines.editor.inStoryline", { name: storyline.name }) }}
        </p>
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
        <template v-if="open === 'links'">
          <LinkedContent
            v-if="section"
            :campaign-id="campaignId"
            :asset-id="section.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("storylines.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="open === 'picture'">
          <template v-if="section">
            <CoverPicker
              :campaign-id="campaignId"
              :asset-id="section.assetId"
              :default-alt="section.name"
            />
            <section class="mt-6 flex flex-col gap-3">
              <h3 class="font-heading text-heading">
                {{ t("media.gallery.title") }}
              </h3>
              <GalleryPicker
                :campaign-id="campaignId"
                :asset-id="section.assetId"
                :default-alt="section.name"
              />
            </section>
          </template>
          <InfoNote v-else>
            {{ t("storylines.editor.pictureAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="open === 'history'">
          <HistoryPanel
            v-if="section"
            :campaign-id="campaignId"
            :asset-id="section.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <SectionOutcomesField
          v-else-if="open === 'outcomes'"
          v-model:form="editing.form"
          :errors="editing.errors"
          :used-keys="usedOutcomes"
          :linear="storyline.structure === 'LINEAR'"
        />
        <SectionEffectsField
          v-else-if="open === 'effects'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <SectionVariantsField
          v-else-if="open === 'variants'"
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :storyline="storyline"
        />
        <MusicFields
          v-else-if="open === 'music'"
          v-model:playlist="editing.form.playlistAssetId"
          v-model:sounds="editing.form.ambienceAssetIds"
          :campaign-id="campaignId"
          has-playlist
          has-sounds
          sound-kind="AMBIENCE"
          :sounds-max="AMBIENCE_MAX"
          playlist-name="playlistAssetId"
          sounds-name="ambienceAssetIds"
          :playlist-hint="storyline.playlistAssetId ? t('audio.music.scenePlaylistInherits') : t('audio.music.scenePlaylistHint')"
          :sounds-label="t('audio.music.ambience')"
          :sounds-hint="t('audio.music.sceneAmbienceHint', { max: AMBIENCE_MAX })"
          :errors="{ playlist: editing.errors.playlistAssetId, sounds: editing.errors.ambienceAssetIds }"
        />
        <SectionStepsField
          v-else-if="open === 'steps'"
          v-model:steps="editing.form.steps"
          :campaign-id="campaignId"
          :errors="editing.errors"
        />
        <SectionFields
          v-else
          v-model:form="editing.form"
          :campaign-id="campaignId"
          :errors="editing.errors"
          :acts="storyline.acts"
          :storyline="storyline"
          :part="open === 'texts' ? 'texts' : 'basics'"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

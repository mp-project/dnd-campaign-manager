<script setup lang="ts">
/**
 * Creating and changing a sound in the editor drawer (child routes of the ambience and effects
 * tabs: `…/musik/ambience/neu`, `…/musik/ambience/:sound/bearbeiten`, the same below `effekte`;
 * the tab gives a new sound its kind). Sections: basics, file & playback (the file saved at once,
 * so only once the sound exists: a new sound opens its editor there after saving), links and
 * history. `?abschnitt=datei` opens the file. Closing leads to the tab of the sound's kind.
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

import type { SoundKind } from "../api";
import MusicUsages from "../components/MusicUsages.vue";
import SoundFields from "../components/SoundFields.vue";
import SoundFileField from "../components/SoundFileField.vue";
import { useSoundEditing } from "../editing";
import { editableSoundQuery } from "../queries";

type Section = "usages" | "basics" | "file" | "links" | "history";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

/** The tab the editor opened from gives a new sound its kind. */
const routeKind = computed<SoundKind>(() => (String(route.name).startsWith("campaign-audio-effects") ? "EFFECT" : "AMBIENCE"));
const soundId = computed(() => (typeof route.params.sound === "string" ? (parseRefSegment(route.params.sound)?.id ?? null) : null));
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableSoundQuery(id, soundId.value ?? ""),
  () => !!soundId.value,
);
const sound = computed(() => loaded.data.value ?? null);
const editing = useSoundEditing({ campaignId, sound, key: () => soundId.value, kind: () => routeKind.value });

const section = ref<Section>(route.query.abschnitt === "datei" ? "file" : "basics");
const historySection = useHistorySection();
const sections = computed(() => [
  { id: "basics", label: t("audio.editor.sections.basics"), icon: "orig-info" as const, description: t("audio.editor.sections.soundBasicsHint") },
  { id: "file", label: t("audio.editor.sections.file"), icon: "ui-volume" as const, description: t("audio.editor.sections.fileHint") },
  { id: "usages", label: t("audio.editor.sections.usages"), icon: "ui-link" as const, description: t("audio.editor.sections.usagesHint") },
  { id: "links", label: t("audio.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("audio.editor.sections.linksHint") },
  historySection.value,
]);
const tabOf = (kind: SoundKind) => (kind === "EFFECT" ? "campaign-audio-effects" : "campaign-audio-ambience");
const back = computed(() => ({ name: tabOf(sound.value?.kind ?? routeKind.value), params: { campaign: segment.value ?? "" } }));

async function save(): Promise<void> {
  const created = !sound.value;
  const stored = await editing.save();
  if (stored) {
    toast.show(t("audio.toast.soundSaved", { name: stored.name }));
    if (created) {
      // The file needs the stored sound: continue right there.
      await router.replace({
        name: `${tabOf(stored.kind)}-edit`,
        params: { campaign: segment.value ?? "", sound: toRefSegment(stored.id) },
        query: { abschnitt: "datei" },
      });
      return;
    }
    await router.push({ name: tabOf(stored.kind), params: { campaign: segment.value ?? "" } });
    return;
  }
  if (editing.errors.name || editing.errors.summary) section.value = "basics";
  else if (editing.errors.volume) section.value = "file";
  void focusFirstInvalid();
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="soundId ? t('audio.editor.soundEdit') : editing.form.kind === 'EFFECT' ? t('audio.editor.effectNew') : t('audio.editor.ambienceNew')"
    :sections="sections"
    :status="sound?.status"
    :icon="editing.form.kind === 'EFFECT' ? 'ui-sparkle' : 'ui-volume'"
    :save-label="t('audio.editor.soundSave')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!soundId || !!sound)"
    @save="save"
  >
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="soundId && loaded.isPending.value"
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
        v-else-if="soundId && (loaded.isError.value || !sound)"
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
        <div
          v-if="current === 'file'"
          class="flex flex-col gap-6"
        >
          <section>
            <h3 class="section-title mb-2">
              {{ t("audio.soundFile.title") }}
            </h3>
            <SoundFileField
              v-if="sound && campaignId"
              :campaign-id="campaignId"
              :asset-id="sound.assetId"
              :file="sound.file"
            />
            <InfoNote v-else>
              {{ t("audio.editor.fileAfterSave") }}
            </InfoNote>
          </section>
          <section>
            <h3 class="section-title mb-2">
              {{ t("audio.editor.playback") }}
            </h3>
            <SoundFields
              v-model:form="editing.form"
              :errors="editing.errors"
              part="playback"
            />
          </section>
        </div>
        <template v-else-if="current === 'usages'">
          <MusicUsages
            v-if="sound && campaignId"
            :id="sound.id"
            :campaign-id="campaignId"
            kind="sound"
          />
          <InfoNote v-else>
            {{ t("audio.editor.usagesAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'links'">
          <LinkedContent
            v-if="sound && campaignId"
            :campaign-id="campaignId"
            :asset-id="sound.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("audio.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="sound && campaignId"
            :campaign-id="campaignId"
            :asset-id="sound.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <SoundFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          part="basics"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

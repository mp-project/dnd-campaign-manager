<script setup lang="ts">
/**
 * Planning and changing a session in the content window (child route of the list: `…/sessions/neu`,
 * `…/sessions/:session/bearbeiten`). Sections: basics (name, times, online or in person, place,
 * reply date), participants, texts (announcement, invitation text, agenda), preparation (start scene,
 * prepared content), for a played session its review (duration, who came, recap, protocol and
 * whether the participants read it), links and history once it exists. A new session is saved as a draft and opens
 * in its dialog, where it is invited. Moving day, time or place of an invited session asks below
 * the times whether the participants are told and asked again.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import CheckBox from "@/components/base/CheckBox.vue";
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
import Badge from "@/components/base/Badge.vue";

import type { FullSession } from "../api";
import SessionFields from "../components/SessionFields.vue";
import { editableSessionQuery } from "../queries";
import { sectionOf, useSessionEditing } from "../sessionEditing";
import { STATE_LOOK } from "../model";
import { useSessionFormat } from "../format";

type Section = "basics" | "participants" | "texts" | "preparation" | "played" | "links" | "history";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { campaign, campaignId, segment } = useCurrentCampaign();

const sessionId = computed(() => (typeof route.params.session === "string" ? (parseRefSegment(route.params.session)?.id ?? null) : null));
const loaded = useCampaignQuery(campaignId, (id) => editableSessionQuery(id, sessionId.value ?? ""), () => !!sessionId.value);
const session = computed<FullSession | null>(() => loaded.data.value ?? null);

const editing = useSessionEditing({ campaignId, session, key: () => sessionId.value ?? "new" });
const movesInvited = computed(() => {
  void JSON.stringify(editing.form);
  return editing.movesInvited();
});

const section = ref<Section>("basics");
const historySection = useHistorySection();
const sections = computed(() => [
  { id: "basics", label: t("sessions.editor.sections.basics"), icon: "orig-info" as const, description: t("sessions.editor.sections.basicsHint") },
  { id: "participants", label: t("sessions.editor.sections.participants"), icon: "ui-users" as const, description: t("sessions.editor.sections.participantsHint") },
  { id: "texts", label: t("sessions.editor.sections.texts"), icon: "orig-beschreibung" as const, description: t("sessions.editor.sections.textsHint") },
  { id: "preparation", label: t("sessions.editor.sections.preparation"), icon: "nav-storylines" as const, description: t("sessions.editor.sections.preparationHint") },
  ...(session.value?.state === "PLAYED"
    ? [{ id: "played", label: t("sessions.editor.sections.played"), icon: "ui-check-circle" as const, description: t("sessions.editor.sections.playedHint") }]
    : []),
  { id: "links", label: t("sessions.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("sessions.editor.sections.linksHint") },
  historySection.value,
]);
const back = computed(() => ({ name: "campaign-sessions", params: { campaign: segment.value ?? "" } }));
const overview = computed(() => (sessionId.value ? { name: "campaign-sessions-session", params: route.params, query: route.query } : undefined));

async function save(): Promise<void> {
  const created = !session.value;
  const stored = await editing.save();
  if (stored) {
    const createdKey = stored.participantIds.length > 0 ? "sessions.toast.created" : "sessions.toast.createdNobody";
    toast.show(t(created ? createdKey : "sessions.toast.saved", { name: stored.name }));
    // A new session opens in its overview, where it is invited.
    if (created) {
      await router.replace({ name: "campaign-sessions-session", params: { campaign: segment.value ?? "", session: toRefSegment(stored.id) } });
    }
    return;
  }
  const first = Object.keys(editing.errors)[0];
  if (first) {
    section.value = sectionOf(first);
    void focusFirstInvalid();
  }
}

const ready = computed(() => !campaign.value?.readOnly && (!sessionId.value || (!!session.value && session.value.state !== "CANCELLED")));
const format = useSessionFormat();
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="sessionId ? (session?.name ?? t('sessions.editor.titleEdit')) : t('sessions.editor.titleNew')"
    :view-to="overview"
    :sections="sections"
    :summary="session?.summary"
    icon="nav-sessions"
    :save-label="sessionId ? t('sessions.editor.save') : t('sessions.editor.saveNew')"
    :close-to="back"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="ready"
    @save="save"
  >
    <template
      v-if="session"
      #facts
    >
      <Badge
        :tone="STATE_LOOK[session.state].tone"
        :icon="STATE_LOOK[session.state].icon"
      >
        {{ t(`sessions.states.${session.state}`) }}
      </Badge>
      <span class="text-[0.9375rem] text-ink-2">{{ format.when(session) }}</span>
    </template>
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="sessionId && loaded.isPending.value"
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
        v-else-if="sessionId && (loaded.isError.value || !session)"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <CampaignReadOnlyNote v-else-if="campaign?.readOnly" />
      <InfoNote
        v-else-if="session?.state === 'CANCELLED'"
        tone="danger"
      >
        {{ t("sessions.dialog.cancelled") }}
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
            v-if="session"
            :campaign-id="campaignId"
            :asset-id="session.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("sessions.editor.linksAfterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="session"
            :campaign-id="campaignId"
            :asset-id="session.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <template v-else>
          <SessionFields
            v-model:form="editing.form"
            :campaign-id="campaignId"
            :errors="editing.errors"
            :played="session?.state === 'PLAYED'"
            :part="current === 'participants' || current === 'texts' || current === 'preparation' || current === 'played' ? current : 'basics'"
          />
          <div
            v-if="current === 'basics' && movesInvited"
            class="mt-4 rounded-control border border-gold-soft bg-parchment-sunk p-3"
          >
            <p class="font-bold text-heading">
              {{ t("sessions.editor.notice.title") }}
            </p>
            <CheckBox
              v-model="editing.notice.inform"
              :label="t('sessions.editor.notice.inform')"
              :description="t('sessions.editor.notice.informHint')"
            />
            <CheckBox
              v-model="editing.notice.resetResponses"
              :label="t('sessions.editor.notice.resetResponses')"
              :description="t('sessions.editor.notice.resetResponsesHint')"
            />
          </div>
          <InfoNote
            v-if="current === 'participants' && session?.state === 'INVITED'"
            class="mt-4"
          >
            {{ t("sessions.editor.participantsInvited") }}
          </InfoNote>
        </template>
      </template>
    </template>
  </EditorDrawer>
</template>

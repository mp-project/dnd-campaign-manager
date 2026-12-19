<script setup lang="ts">
/**
 * Writing a note in the content window (child route of the notes or lore list: `…/neu`,
 * `…/:note/bearbeiten`). Sections: content, who reads it, and the GM
 * notes. Game master and editors start new notes for their own eyes (`GM_ONLY`); a lore page
 * starts lore entries.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import HistoryPanel from "@/modules/history/components/HistoryPanel.vue";
import { useHistorySection } from "@/modules/history/section";
import { settingsQuery } from "@/modules/campaign-settings/queries";
import { provideContentMentions } from "@/core/content/contentMentions";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import type { FullNote, NoteCategory } from "../api";
import NoteFields from "../components/NoteFields.vue";
import { useNoteEditing } from "../noteEditing";
import { editableNoteQuery } from "../queries";
import { useCampaignReaders } from "../campaignReaders";

const props = defineProps<{ category?: NoteCategory }>();

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const me = useMe();
const { isGameMaster, role } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const noteId = computed(() => {
  const param = route.params.note;
  return typeof param === "string" ? (parseRefSegment(param)?.id ?? null) : null;
});
const loaded = useCampaignQuery(
  campaignId,
  (id) => editableNoteQuery(id, noteId.value ?? ""),
  () => !!noteId.value,
);
const note = computed<FullNote | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));
const settings = useCampaignQuery(campaignId, settingsQuery);

const myId = computed(() => me.data.value?.id ?? null);
/** Everybody of the campaign (for `@` mentions) and the players a note can be opened to. */
const { memberReaders, players } = useCampaignReaders(campaignId, myId);
const isPlayer = computed(() => role.value === "PLAYER" && !isGameMaster.value);
const withGmNotes = computed(() => !isPlayer.value);
const isAuthor = computed(() => !note.value || note.value.authorId === myId.value);
const canShare = computed(() => !isPlayer.value || (settings.data.value?.playerRights.shareNotes ?? false));
// Mentions in the text show current names and open their content.
provideContentMentions(campaignId, () => memberReaders.value);

const editing = useNoteEditing({
  campaignId,
  note,
  key: () => noteId.value,
  defaults: () => ({ category: props.category ?? "NOTE", visibility: isPlayer.value ? "PRIVATE" : "GM_ONLY" }),
  withGmNotes,
});

const section = ref("content");
const historySection = useHistorySection();
const sections = computed(() => [...([
  { id: "content", label: t("notes.editor.sections.content"), icon: "orig-notiz" as const, description: t("notes.editor.sections.contentHint") },
  { id: "audience", label: t("notes.editor.sections.audience"), icon: "ui-eye" as const, description: t("notes.editor.sections.audienceHint") },
  { id: "links", label: t("notes.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("notes.editor.sections.linksHint") },
  ...(withGmNotes.value
    ? [{ id: "gm", label: t("notes.editor.sections.gm"), icon: "ui-lock" as const, description: t("notes.editor.sections.gmHint") }]
    : []),
]), historySection.value]);
const list = computed(() => ({ name: route.matched.at(-2)?.name ?? "campaign-notes", params: { campaign: segment.value ?? "" } }));

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored) {
    toast.show(t("notes.editor.saved"));
    if (!noteId.value) {
      await router.replace({ name: String(route.name).replace(/-new$/, "-edit"), params: { ...route.params, note: toRefSegment(stored.id) } });
    }
  } else if (editing.errors.name || editing.errors.summary || editing.errors.visibleTo) {
    section.value = editing.errors.name || editing.errors.summary ? "content" : "audience";
    void focusFirstInvalid();
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="noteId ? (note?.name ?? t('notes.editor.titleEdit')) : t('notes.editor.titleNew')"
    :sections="sections"
    :status="note?.status"
    icon="nav-notizen"
    :save-label="t('notes.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
    :ready="!campaign?.readOnly && (!noteId || !!note)"
    @save="save"
  >
    <template #default="{ section: current }">
      <SkeletonSwitch
        v-if="noteId && loaded.isPending.value"
        loading
      >
        <template #skeleton>
          <FormSkeleton
            bare
            textarea
            no-footer
            :fields="4"
          />
        </template>
      </SkeletonSwitch>
      <InfoNote
        v-else-if="noteId && loaded.isError.value"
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
        >
          {{ editing.failure.value }}
        </InfoNote>
        <template v-if="current === 'links'">
          <LinkedContent
            v-if="note && campaignId"
            :campaign-id="campaignId"
            :asset-id="note.assetId"
            editable
          />
          <InfoNote v-else>
            {{ t("common.links.afterSave") }}
          </InfoNote>
        </template>
        <template v-else-if="current === 'history'">
          <HistoryPanel
            v-if="note && campaignId"
            :campaign-id="campaignId"
            :asset-id="note.assetId"
          />
          <InfoNote v-else>
            {{ t("history.afterSave") }}
          </InfoNote>
        </template>
        <NoteFields
          v-else
          v-model:form="editing.form"
          :errors="editing.errors"
          :part="(current as 'content' | 'audience' | 'gm') ?? 'content'"
          :players="players"
          :members="memberReaders"
          :is-author="isAuthor"
          :can-share="canShare"
          :with-gm-notes="withGmNotes"
          :campaign-id="campaignId"
        />
      </template>
    </template>
  </EditorDrawer>
</template>

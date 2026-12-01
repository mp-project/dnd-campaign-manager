<script setup lang="ts">
/**
 * Writing a note in the editor drawer (child route of the notes or lore list: `…/neu`,
 * `…/:note/bearbeiten`), back to that list afterwards. Sections: content, who reads it, and the GM
 * notes. Game master and editors start new notes for their own eyes (`GM_ONLY`); a lore page
 * starts lore entries.
 */
import { parseRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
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
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import { settingsQuery } from "@/modules/campaign-settings/queries";
import { provideContentMentions } from "@/core/content/contentMentions";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";

import type { FullNote, NoteCategory } from "../api";
import NoteFields, { type Reader } from "../components/NoteFields.vue";
import { useNoteEditing } from "../noteEditing";
import { noteQuery } from "../queries";

const props = defineProps<{ category?: NoteCategory }>();

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const me = useMe();
const { isGameMaster, role } = useCan();
const { campaignId, segment } = useCurrentCampaign();

const noteId = computed(() => {
  const param = route.params.note;
  return typeof param === "string" ? (parseRefSegment(param)?.id ?? null) : null;
});
const loaded = useQuery(
  computed(() => ({ ...noteQuery(campaignId.value ?? "", noteId.value ?? ""), enabled: !!campaignId.value && !!noteId.value })),
);
const note = computed<FullNote | null>(() => (loaded.data.value?.view === "FULL" ? loaded.data.value : null));
const members = useQuery(computed(() => ({ ...membersQuery(campaignId.value ?? ""), enabled: !!campaignId.value })));
const settings = useQuery(computed(() => ({ ...settingsQuery(campaignId.value ?? ""), enabled: !!campaignId.value })));

const myId = computed(() => me.data.value?.id ?? null);
const isPlayer = computed(() => role.value === "PLAYER" && !isGameMaster.value);
const withGmNotes = computed(() => !isPlayer.value);
const isAuthor = computed(() => !note.value || note.value.authorId === myId.value);
const canShare = computed(() => !isPlayer.value || (settings.data.value?.playerRights.shareNotes ?? false));
// Mentions in the text show current names and open their content.
provideContentMentions(campaignId, () => memberReaders.value);
/** Everybody of the campaign, for `@` mentions. */
const memberReaders = computed<Reader[]>(() =>
  (members.data.value?.data ?? []).map((member) => ({ userId: member.userId, displayName: member.displayName })),
);
const players = computed<Reader[]>(() =>
  (members.data.value?.data ?? [])
    .filter((member) => member.role === "PLAYER" && !member.isOwner && member.userId !== myId.value)
    .map((member) => ({ userId: member.userId, displayName: member.displayName })),
);

const editing = useNoteEditing({
  campaignId,
  note,
  key: () => noteId.value,
  defaults: () => ({ category: props.category ?? "NOTE", visibility: isPlayer.value ? "PRIVATE" : "GM_ONLY" }),
  withGmNotes,
});

const section = ref("content");
const sections = computed(() => [
  { id: "content", label: t("notes.editor.sections.content"), icon: "orig-notiz" as const, description: t("notes.editor.sections.contentHint") },
  { id: "audience", label: t("notes.editor.sections.audience"), icon: "ui-eye" as const, description: t("notes.editor.sections.audienceHint") },
  { id: "links", label: t("notes.editor.sections.links"), icon: "orig-verknuepfung" as const, description: t("notes.editor.sections.linksHint") },
  ...(withGmNotes.value
    ? [{ id: "gm", label: t("notes.editor.sections.gm"), icon: "ui-lock" as const, description: t("notes.editor.sections.gmHint") }]
    : []),
]);
const list = computed(() => ({ name: route.matched.at(-2)?.name ?? "campaign-notes", params: { campaign: segment.value ?? "" } }));

async function save(): Promise<void> {
  if (await editing.save()) await router.push(list.value);
  else if (editing.errors.name || editing.errors.summary || editing.errors.visibleTo) {
    section.value = editing.errors.name || editing.errors.summary ? "content" : "audience";
    // The drawer makes the page behind inert, so the first invalid field in the document is its own.
    void focusFirstInvalid();
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="noteId ? t('notes.editor.titleEdit') : t('notes.editor.titleNew')"
    :sections="sections"
    :status="note?.status"
    icon="nav-notizen"
    :save-label="t('notes.editor.save')"
    :close-to="list"
    :busy="editing.busy.value"
    :unsaved="editing.unsaved.value"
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
      <template v-else>
        <VersionConflictNote
          v-if="editing.conflict.value"
          class="mb-4"
          :busy="editing.busy.value"
          @reload="editing.reset()"
          @keep="save"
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

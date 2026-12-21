<script setup lang="ts">
/**
 * The notes in the player view (`/k/<campaign>/spiel/notizen`): own notes (`?bereich` empty) and the
 * ones opened to the player (`?bereich=geteilt`), list and note side by side (one after the other
 * on mobile). The picked note is in the address (`?notiz=`). Own notes are edited in place, the
 * others are read. New notes start private; sharing them needs the game master's permission.
 */
import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { computed, nextTick, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import NoteCardSkeleton from "../components/NoteCardSkeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import Icon from "@/components/base/Icon.vue";
import TextInput from "@/components/base/TextInput.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignInfiniteQuery, useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { offerPageOptions } from "@/core/ui/pageOptions";
import { useFormat } from "@/core/i18n/format";
import { useSettledTerm } from "@/core/search/settledTerm";
import { provideContentMentions } from "@/core/content/contentMentions";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import LinkedContent from "@/modules/asset-links/components/LinkedContent.vue";
import { settingsQuery } from "@/modules/campaign-settings/queries";

import type { FullNote, NoteListItem } from "../api";
import NoteFields from "../components/NoteFields.vue";
import { CATEGORY_ICON } from "../model";
import { useNoteEditing } from "../noteEditing";
import { editableNoteQuery, noteQuery, notesQuery } from "../queries";
import { useCampaignReaders } from "../campaignReaders";

const { t } = useAppI18n();
const { relative } = useFormat();
const route = useRoute();
const router = useRouter();
const me = useMe();
const { campaign, campaignId } = useCurrentCampaign();
const myId = computed(() => me.data.value?.id ?? null);
/** Everybody of the campaign (for `@` mentions) and the players a note can be opened to. */
const { members, memberReaders, players } = useCampaignReaders(campaignId, myId);

const shared = computed(() => route.query.bereich === "geteilt");
const tabs = computed<TabItem[]>(() => [
  { id: "mine", label: t("notes.player.tabs.mine"), icon: "orig-notiz", to: { query: {} } },
  { id: "shared", label: t("notes.player.tabs.shared"), icon: "ui-users", to: { query: { bereich: "geteilt" } } },
]);

const term = ref("");
const search = useSettledTerm(term);
const notes = useCampaignInfiniteQuery(campaignId, (id) =>
  notesQuery(id, {
    ...(shared.value ? {} : { mine: true }),
    ...(search.value ? { search: search.value } : {}),
  }),
);
const items = computed<NoteListItem[]>(() =>
  (notes.data.value?.pages.flatMap((page) => page.data) ?? []).filter((note) =>
    shared.value ? note.authorId !== myId.value : true,
  ),
);

const names = computed(() => new Map((members.data.value?.data ?? []).map((member) => [member.userId, member.displayName])));
// Mentions in the notes read here show current names and open their content.
provideContentMentions(campaignId, () => memberReaders.value);
const settings = useCampaignQuery(campaignId, settingsQuery);
const canShare = computed(() => settings.data.value?.playerRights.shareNotes ?? false);

/** The picked note, from the address; `neu` writes a new one. */
const picked = computed(() => {
  const value = route.query.notiz;
  if (value === "neu") return "new" as const;
  return typeof value === "string" ? (parseRefSegment(value)?.id ?? null) : null;
});
const pickedId = computed(() => (picked.value && picked.value !== "new" ? picked.value : null));
const detail = useCampaignQuery(
  campaignId,
  (id) => noteQuery(id, pickedId.value ?? ""),
  () => !!pickedId.value,
);
const isOwn = computed(() => detail.data.value?.view === "FULL" && detail.data.value.authorId === myId.value);
/** One's own note opens for writing, so as it was written. */
const written = useCampaignQuery(campaignId, (id) => editableNoteQuery(id, pickedId.value ?? ""), () => isOwn.value && !!pickedId.value);
const ownNote = computed<FullNote | null>(() => (isOwn.value && written.data.value?.view === "FULL" ? written.data.value : null));
const reading = computed(() => (detail.data.value && !isOwn.value ? detail.data.value : null));
const writing = computed(() => picked.value === "new" || !!ownNote.value);

const editing = useNoteEditing({
  campaignId,
  note: ownNote,
  key: () => picked.value,
  defaults: () => ({ visibility: "PRIVATE" }),
  withGmNotes: computed(() => false),
});
// Another note, "new" or leaving the page asks first while the input isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

const panel = ref<HTMLElement>();
const reducedMotion = useReducedMotion();
/**
 * Mobile shows list and note one below the other: picking a note is a step forward there (history
 * entry, so "back" returns to the list) and scrolls to the note. Desktop shows both side by side and
 * only swaps the note.
 */
async function pick(value: string): Promise<void> {
  const mobile = !!window.matchMedia?.("(max-width: 767px)").matches;
  const to = { query: { ...route.query, notiz: value } };
  await (mobile ? router.push(to) : router.replace(to));
  await nextTick();
  if (mobile) panel.value?.scrollIntoView({ behavior: reducedMotion.value ? "auto" : "smooth", block: "start" });
}

async function save(): Promise<void> {
  const stored = await editing.save();
  if (stored && picked.value === "new") await router.replace({ query: { notiz: toRefSegment(stored.id) } });
  else if (!stored && (editing.errors.name || editing.errors.summary)) void focusFirstInvalid(panel.value);
}

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("notes.title") },
]);
offerPageOptions("action", () => [
  { id: "create", label: t("notes.player.newNote"), icon: "aktion-hinzufuegen", action: () => void router.replace({ query: { notiz: "neu" } }) },
]);
</script>

<template>
  <PageHeader
    :title="t('notes.title')"
    icon="nav-notizen"
    :subtitle="t('notes.playerSubtitle')"
    :breadcrumb="breadcrumb"
  >
    <template #actions>
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        @click="router.replace({ query: { notiz: 'neu' } })"
      >
        {{ t("notes.player.newNote") }}
      </BaseButton>
    </template>
    <template #mobile-actions>
      <!-- Phones: the head has no room for the label beside the title. -->
      <IconButton
        icon="aktion-hinzufuegen"
        :label="t('notes.player.newNote')"
        variant="primary"
        @click="router.replace({ query: { notiz: 'neu' } })"
      />
    </template>
  </PageHeader>

  <TabNav
    :tabs="tabs"
    :model-value="shared ? 'shared' : 'mine'"
    :label="t('notes.player.tabs.label')"
  />

  <div class="grid gap-6 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] xl:grid-cols-[27.5rem_minmax(0,1fr)]">
    <div class="min-w-0">
      <label>
        <span class="sr-only">{{ t("notes.search.label") }}</span>
        <TextInput
          v-model="term"
          type="search"
          icon="aktion-suchen"
          :placeholder="t('notes.search.placeholder')"
        />
      </label>
      <SkeletonSwitch
        v-if="notes.isPending.value"
        class="mt-4"
        loading
      >
        <template #skeleton>
          <NoteCardSkeleton
            list
            :count="4"
          />
        </template>
      </SkeletonSwitch>
      <InfoNote
        v-else-if="notes.isError.value"
        tone="danger"
        class="mt-4"
      >
        {{ t(errorMessageKey(notes.error.value)) }}
      </InfoNote>
      <ul
        v-else
        class="mt-4 flex flex-col gap-3"
      >
        <li
          v-for="note in items"
          :key="note.id"
        >
          <button
            type="button"
            class="card w-full border-l-4 p-4 text-left transition-colors hover:bg-parchment-sunk"
            :class="pickedId === note.id ? '!border-l-brand bg-parchment-sunk' : 'border-l-line'"
            :aria-current="pickedId === note.id ? 'true' : undefined"
            @click="pick(toRefSegment(note.id))"
          >
            <span class="flex items-start gap-3">
              <Icon
                :name="note.pinned ? 'ui-pin' : CATEGORY_ICON[note.category]"
                :size="20"
                class="mt-0.5 shrink-0"
                :class="note.pinned ? 'text-brand' : 'text-gold'"
              />
              <span class="min-w-0 flex-1">
                <span class="block font-heading text-[1.0625rem] font-bold text-heading">{{ note.name }}</span>
                <span class="mt-1.5 flex flex-wrap items-center gap-2">
                  <!-- i18n-dynamic: notes.categories.* -->
                  <Badge tone="outline">{{ t(`notes.categories.${note.category}`) }}</Badge>
                  <span
                    v-if="note.authorId !== myId"
                    class="meta"
                  >{{ t("notes.reader.by", { name: names.get(note.authorId) ?? t("notes.card.unknownAuthor") }) }}</span>
                </span>
              </span>
              <span class="meta shrink-0">{{ relative(note.updatedAt) }}</span>
            </span>
          </button>
        </li>
        <li
          v-if="!items.length"
          class="card p-6 text-center text-ink-2"
        >
          {{ search ? t("notes.emptyFilter") : t("notes.empty") }}
        </li>
      </ul>
      <BaseButton
        v-if="notes.hasNextPage.value"
        class="mt-3 w-full"
        :disabled="notes.isFetchingNextPage.value"
        @click="notes.fetchNextPage()"
      >
        {{ t("notes.loadMore") }}
      </BaseButton>
    </div>

    <!-- Phones stack the list above the panel: with nothing picked it would only point "to the left". -->
    <section
      ref="panel"
      class="card scroll-mt-4 p-4 md:block md:p-5"
      :class="!picked && 'hidden'"
      aria-labelledby="note-panel-title"
    >
      <SkeletonSwitch
        v-if="pickedId && (detail.isPending.value || (isOwn && written.isPending.value))"
        loading
      >
        <template #skeleton>
          <FormSkeleton
            bare
            textarea
            :fields="3"
          />
        </template>
      </SkeletonSwitch>
      <InfoNote
        v-else-if="pickedId && (detail.isError.value || (isOwn && written.isError.value))"
        tone="danger"
      >
        {{ t(errorMessageKey(detail.error.value ?? written.error.value)) }}
      </InfoNote>
      <template v-else-if="writing">
        <h2
          id="note-panel-title"
          class="section-title mb-4"
        >
          {{ ownNote ? t("notes.editor.titleEdit") : t("notes.editor.titleNew") }}
        </h2>
        <form
          novalidate
          @submit.prevent="save"
        >
          <NoteFields
            v-model:form="editing.form"
            :errors="editing.errors"
            part="all"
            :players="players"
            :members="memberReaders"
            :is-author="true"
            :can-share="canShare"
            :with-gm-notes="false"
            :campaign-id="campaignId"
          />
          <LinkedContent
            v-if="ownNote && campaignId"
            class="mt-5"
            :campaign-id="campaignId"
            :asset-id="ownNote.assetId"
            editable
          />
          <InfoNote
            v-else
            class="mt-5"
          >
            {{ t("common.links.afterSave") }}
          </InfoNote>
          <VersionConflictNote
            v-if="editing.conflict.value"
            class="mt-4"
            :busy="editing.busy.value"
            :asked="editing.asked.value"
            @reload="editing.reset()"
            @keep="editing.keep(save)"
          />
          <p
            v-else
            class="mt-4 min-h-6"
            aria-live="polite"
          >
            <span
              v-if="editing.failure.value"
              class="text-danger"
            >{{ editing.failure.value }}</span>
            <span
              v-else-if="editing.saved.value"
              class="meta"
            >{{ t("notes.editor.saved") }}</span>
          </p>
          <div class="mt-2 flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-between">
            <BaseButton
              :disabled="!editing.dirty.value || editing.busy.value"
              @click="editing.reset()"
            >
              {{ t("notes.editor.discard") }}
            </BaseButton>
            <BaseButton
              type="submit"
              variant="primary"
              icon="aktion-speichern"
              :disabled="editing.busy.value"
            >
              {{ t("notes.editor.save") }}
            </BaseButton>
          </div>
        </form>
      </template>
      <template v-else-if="reading">
        <div class="flex flex-wrap items-center gap-3">
          <h2
            id="note-panel-title"
            class="section-title flex-1"
          >
            {{ reading.name }}
          </h2>
          <Badge
            tone="blue"
            icon="ui-users"
          >
            {{ t("notes.reader.by", { name: names.get(reading.authorId) ?? t("notes.card.unknownAuthor") }) }}
          </Badge>
        </div>
        <p class="meta mt-1">
          {{ t("notes.reader.readOnly") }} · {{ t("notes.reader.updated", { when: relative(reading.updatedAt) }) }}
        </p>
        <p
          v-if="reading.summary"
          class="mt-3 text-ink-2"
        >
          {{ reading.summary }}
        </p>
        <SafeHtml
          class="mt-4"
          :html="reading.contentHtml"
        />
        <LinkedContent
          v-if="campaignId"
          class="mt-5"
          :campaign-id="campaignId"
          :asset-id="reading.assetId"
        />
      </template>
      <p
        v-else
        id="note-panel-title"
        class="py-10 text-center text-ink-2"
      >
        {{ t("notes.player.pick") }}
      </p>
    </section>
  </div>
  <InfoNote
    class="mt-4"
    icon="ui-lock"
  >
    {{ t("notes.gmOnlyInfo") }}
  </InfoNote>
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>

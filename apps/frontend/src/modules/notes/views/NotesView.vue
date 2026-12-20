<script setup lang="ts">
/**
 * The notes of the campaign for game master and editors (`/k/<campaign>/notizen`), and the lore
 * entries under "Welt" (`…/welt/lore`, `category` LORE): every note they read, that is all but the
 * ones private to somebody else, pinned ones first. Search and filters ask the server; the cards
 * open the editor drawer, their menu pins, archives and restores.
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignInfiniteQuery, useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useSettledTerm } from "@/core/search/settledTerm";
import { useEntryRoute } from "@/core/ui/contentWindow";
import { offerPageOptions } from "@/core/ui/pageOptions";
import { useToast } from "@/core/ui/toast";
import { membersQuery } from "@/modules/campaign-memberships/queries";

import { archiveNote, type NoteCategory, type NoteListItem, type NotesFilter, restoreNote, updateNote } from "../api";
import NoteCard from "../components/NoteCard.vue";
import NoteCardSkeleton from "../components/NoteCardSkeleton.vue";
import { NOTE_CATEGORIES } from "../model";
import { notesQuery } from "../queries";

const props = defineProps<{ category?: NoteCategory }>();

type Scope = "all" | "mine" | "PRIVATE" | "GM_ONLY" | "SELECTED" | "ALL" | "archived";

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const { campaign, campaignId, segment } = useCurrentCampaign();
const lore = computed(() => props.category === "LORE");
const archivedCampaign = computed(() => !!campaign.value?.archivedAt);

const term = ref("");
const search = useSettledTerm(term);
const scope = ref<Scope>("all");
const chosenCategory = ref<NoteCategory | "">("");

const filter = computed<NotesFilter>(() => {
  const chosen = props.category ?? (chosenCategory.value || undefined);
  return {
    ...(chosen ? { category: chosen } : {}),
    ...(search.value ? { search: search.value } : {}),
    ...(scope.value === "mine" ? { mine: true } : {}),
    ...(scope.value === "archived" ? { status: "ARCHIVED" } : {}),
    ...(["PRIVATE", "GM_ONLY", "SELECTED", "ALL"].includes(scope.value)
      ? { visibility: scope.value as NotesFilter["visibility"] }
      : {}),
  };
});
const notes = useCampaignInfiniteQuery(campaignId, (id) => notesQuery(id, filter.value));
const items = computed<NoteListItem[]>(() => notes.data.value?.pages.flatMap((page) => page.data) ?? []);

const members = useCampaignQuery(campaignId, membersQuery);
const names = computed(() => new Map((members.data.value?.data ?? []).map((member) => [member.userId, member.displayName])));

const scopeOptions = computed(() => [
  { value: "all" as const, label: t("notes.filter.all") },
  { value: "mine" as const, label: t("notes.filter.mine") },
  { value: "PRIVATE" as const, label: t("notes.filter.private") },
  { value: "GM_ONLY" as const, label: t("notes.filter.gm") },
  { value: "SELECTED" as const, label: t("common.visibility.selected.label") },
  { value: "ALL" as const, label: t("common.visibility.all.label") },
  { value: "archived" as const, label: t("notes.filter.archived") },
]);
// i18n-dynamic: notes.categories.*
const categoryOptions = computed(() => [
  { value: "" as const, label: t("notes.filter.allCategories") },
  ...NOTE_CATEGORIES.map((value) => ({ value, label: t(`notes.categories.${value}`) })),
]);

const base = computed(() => (lore.value ? "campaign-lore" : "campaign-notes"));
const params = computed(() => ({ campaign: segment.value ?? "" }));
const editRoute = (note: NoteListItem) => ({
  name: `${base.value}-edit`,
  params: { ...params.value, note: toRefSegment(note.id) },
});
const entryRoute = useEntryRoute(editRoute, editRoute);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: lore.value ? t("notes.loreTitle") : t("notes.title") },
]);

const failure = ref("");
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "notes") });

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveNote>) => archiveNote(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreNote>) => restoreNote(...args) });
const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateNote>) => updateNote(...args) });

async function run(work: () => Promise<unknown>): Promise<void> {
  failure.value = "";
  try {
    await work();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    await refresh();
  }
}

const archiving = ref<NoteListItem | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const note = archiving.value;
  if (!note || note.view !== "FULL" || !campaignId.value) return;
  archiving.value = null;
  const id = campaignId.value;
  await run(async () => {
    const archived = await archiveMutation.mutateAsync([id, note.id, note.assetVersion]);
    toast.show(t("notes.archivedToast", { name: note.name }), {
      action: { label: t("common.actions.undo"), run: () => run(() => restoreMutation.mutateAsync([id, note.id, archived.assetVersion])) },
    });
  });
}

function menu(note: NoteListItem): DropdownItem[] {
  if (note.view !== "FULL" || archivedCampaign.value || !campaignId.value) return [];
  const id = campaignId.value;
  if (note.status === "ARCHIVED") {
    return [{ label: t("notes.actions.restore"), icon: "ui-refresh", action: () => void run(() => restoreMutation.mutateAsync([id, note.id, note.assetVersion])) }];
  }
  return [
    { label: t("notes.actions.edit"), icon: "aktion-bearbeiten", to: editRoute(note) },
    {
      label: note.pinned ? t("notes.actions.unpin") : t("notes.actions.pin"),
      icon: "ui-pin",
      action: () =>
        void run(() =>
          updateMutation.mutateAsync([
            id,
            note.id,
            { pinned: !note.pinned, expectedVersion: note.version, expectedAssetVersion: note.assetVersion },
          ]),
        ),
    },
    { divider: true },
    { label: t("notes.actions.archive"), icon: "orig-truhe", danger: true, action: () => (archiving.value = note) },
  ];
}
offerPageOptions("action", () =>
  archivedCampaign.value
    ? []
    : [{ id: "create", label: t(lore.value ? "notes.createLore" : "notes.create"), icon: "aktion-hinzufuegen", to: { name: `${base.value}-new`, params: params.value } }],
);
</script>

<template>
  <PageHeader
    :title="lore ? t('notes.loreTitle') : t('notes.title')"
    :icon="lore ? 'orig-buch' : 'nav-notizen'"
    :subtitle="lore ? t('notes.loreSubtitle') : t('notes.subtitle')"
    :breadcrumb="breadcrumb"
  >
    <template
      v-if="!archivedCampaign"
      #actions
    >
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        :to="{ name: `${base}-new`, params }"
      >
        {{ lore ? t("notes.createLore") : t("notes.create") }}
      </BaseButton>
    </template>
  </PageHeader>

  <div
    class="mb-4 flex flex-col gap-3 md:flex-row md:items-center"
    role="search"
  >
    <label class="md:min-w-72 md:flex-1">
      <span class="sr-only">{{ t("notes.search.label") }}</span>
      <TextInput
        v-model="term"
        type="search"
        icon="aktion-suchen"
        :placeholder="t('notes.search.placeholder')"
      />
    </label>
    <label
      v-if="!lore"
      class="md:w-52"
    >
      <span class="sr-only">{{ t("notes.filter.category") }}</span>
      <SelectInput
        v-model="chosenCategory"
        :options="categoryOptions"
      />
    </label>
    <label class="md:w-56">
      <span class="sr-only">{{ t("notes.filter.label") }}</span>
      <SelectInput
        v-model="scope"
        :options="scopeOptions"
        icon="aktion-filter"
      />
    </label>
  </div>

  <InfoNote
    v-if="failure"
    tone="danger"
    class="mb-4"
  >
    {{ failure }}
  </InfoNote>

  <SkeletonSwitch :loading="notes.isPending.value">
    <template #skeleton>
      <NoteCardSkeleton />
    </template>
    <InfoNote
      v-if="notes.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(notes.error.value)) }}
    </InfoNote>
    <template v-else>
      <ResultBar
        :text="notes.hasNextPage.value ? t('notes.shown', items.length, { count: items.length }) : t('notes.count', items.length, { count: items.length })"
        :views="false"
      />
      <ul
        v-if="items.length"
        class="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
      >
        <li
          v-for="note in items"
          :key="note.id"
        >
          <NoteCard
            :note="note"
            :to="entryRoute(note)"
            :names="names"
            :menu="menu(note)"
            class="h-full"
          />
        </li>
      </ul>
      <EmptyState
        v-else-if="filter.search || scope !== 'all' || chosenCategory"
        compact
        icon="aktion-suchen"
        :text="t('notes.emptyFilter')"
      />
      <EmptyState
        v-else
        :icon="lore ? 'orig-buch' : 'nav-notizen'"
        :text="t('notes.empty')"
      >
        <template
          v-if="!archivedCampaign"
          #action
        >
          <BaseButton
            icon="aktion-hinzufuegen"
            :to="{ name: `${base}-new`, params }"
          >
            {{ lore ? t("notes.createLore") : t("notes.create") }}
          </BaseButton>
        </template>
      </EmptyState>
      <div
        v-if="notes.hasNextPage.value"
        class="mt-4 flex justify-center"
      >
        <BaseButton
          :disabled="notes.isFetchingNextPage.value"
          @click="notes.fetchNextPage()"
        >
          {{ t("notes.loadMore") }}
        </BaseButton>
      </div>
    </template>
  </SkeletonSwitch>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('notes.archive.title')"
  >
    <p>{{ t("notes.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton @click="archiving = null">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        @click="confirmArchive"
      >
        {{ t("notes.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>

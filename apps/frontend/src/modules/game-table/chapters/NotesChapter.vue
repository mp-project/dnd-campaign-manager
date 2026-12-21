<script setup lang="ts">
/**
 * The campaign's notes at the table: a new one with title and text (for the game master's side until
 * somebody opens it), and those there are, pinned first. The text of a note loads when it is opened.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { CATEGORY_ICON } from "@/modules/notes/model";
import { notesQuery } from "@/modules/notes/queries";

import NoteReadDialog from "../components/NoteReadDialog.vue";
import QuickNoteDialog from "../components/QuickNoteDialog.vue";
import type { ChapterEmits, ChapterProps } from "./chapterProps";

const props = defineProps<ChapterProps>();
defineEmits<ChapterEmits>();

const { t } = useAppI18n();
const { relative } = useFormat();
const { can } = useCan();
const { campaign } = useCurrentCampaign();
const writable = computed(() => can("notes.create") && !campaign.value?.readOnly);
const query = useCampaignInfiniteQuery(() => props.campaignId, (id) => notesQuery(id, {}));
const notes = computed(() => query.data.value?.pages.flatMap((page) => page.data) ?? []);
const writing = ref(false);
const reading = ref<string | null>(null);
</script>

<template>
  <div class="flow-block grid gap-5">
    <h1 class="chapter-title page-title">
      {{ t("game-table.chapters.notes") }}
    </h1>
    <div v-if="writable">
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        size="md"
        @click="writing = true"
      >
        {{ t("game-table.notes.create") }}
      </BaseButton>
    </div>
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <ListSkeleton :rows="4" />
      </template>
      <InfoNote
        v-if="query.isError.value && !notes.length"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <p
        v-else-if="!notes.length"
        class="text-ink-2"
      >
        {{ t("game-table.notes.empty") }}
      </p>
      <ul
        v-else
        class="grid gap-2"
      >
        <li
          v-for="note in notes"
          :key="note.id"
        >
          <button
            type="button"
            class="flex w-full items-start gap-3 rounded-control border border-line bg-parchment-card p-3 text-left hover:border-gold"
            data-track="game-table.note.open"
            @click="reading = note.id"
          >
            <Icon
              :name="note.pinned ? 'ui-pin' : CATEGORY_ICON[note.category]"
              :size="20"
              class="mt-0.5 shrink-0"
              :class="note.pinned ? 'text-brand' : 'text-gold'"
            />
            <span class="grid min-w-0 flex-1 gap-0.5">
              <span class="font-semibold text-heading">{{ note.name }}</span>
              <span
                v-if="note.summary"
                class="text-[0.9375rem] text-ink-2"
              >{{ note.summary }}</span>
              <span class="meta">{{ relative(note.updatedAt) }}</span>
            </span>
          </button>
        </li>
      </ul>
      <div v-if="query.hasNextPage.value">
        <BaseButton
          size="sm"
          :loading="query.isFetchingNextPage.value"
          @click="query.fetchNextPage()"
        >
          {{ t("notes.loadMore") }}
        </BaseButton>
      </div>
    </SkeletonSwitch>
    <QuickNoteDialog
      v-if="writing"
      :campaign-id="campaignId"
      @close="writing = false"
    />
    <NoteReadDialog
      v-if="reading"
      :campaign-id="campaignId"
      :note-id="reading"
      @close="reading = null"
    />
  </div>
</template>

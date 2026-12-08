<script setup lang="ts">
/**
 * The inbox (`/konto/postfach`, archive at `/konto/postfach/archiv`): every own letter, newest
 * first, page after page. A letter opens in the letter dialog; archived ones can come back
 * from here. Push messages lead here.
 */
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { type Letter, type LetterTab, restoreLetter } from "../api";
import LetterIcon from "../components/LetterIcon.vue";
import { useLetterText } from "../letters";
import { lettersQuery, reloadLetters } from "../queries";
import { useReadyLetters } from "../ready";
import { useLetterStore } from "../store";

const { t } = useAppI18n();
const { date, relative } = useFormat();
const route = useRoute();
const queryClient = useQueryClient();
const store = useLetterStore();
const textOf = useLetterText();

const tab = computed<LetterTab>(() => (route.name === "inbox-archive" ? "archive" : "current"));
const letters = useInfiniteQuery(computed(() => lettersQuery(tab.value)));
const list = useReadyLetters(
  computed<Letter[]>(() => letters.data.value?.pages.flatMap((page) => page.data) ?? []),
  queryClient,
);
const busy = ref<string | null>(null);
const failure = ref("");

const tabs = computed<TabItem[]>(() => [
  { id: "current", label: t("notifications.inbox.current"), icon: "ui-mail", to: { name: "inbox" } },
  { id: "archive", label: t("notifications.inbox.archive"), icon: "orig-truhe", to: { name: "inbox-archive" } },
]);

const restoreMutation = useMutation({ mutationFn: (id: string) => restoreLetter(id) });

async function restore(letter: Letter): Promise<void> {
  busy.value = letter.id;
  failure.value = "";
  try {
    await restoreMutation.mutateAsync(letter.id);
    await reloadLetters(queryClient);
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <PageHeader
    :title="t('notifications.inbox.title')"
    icon="ui-mail"
    :subtitle="t('notifications.inbox.subtitle')"
    :breadcrumb="[{ label: t('notifications.inbox.breadcrumb'), to: '/dashboard' }, { label: t('notifications.inbox.title') }]"
  />
  <TabNav
    :tabs="tabs"
    :label="t('notifications.inbox.tabs')"
  />

  <section class="card mt-4 p-2 md:p-3">
    <SkeletonSwitch
      v-if="letters.isPending.value"
      class="px-3"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="4"
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <InfoNote
      v-else-if="letters.isError.value"
      tone="danger"
      class="m-2"
    >
      {{ t(errorMessageKey(letters.error.value)) }}
    </InfoNote>
    <p
      v-else-if="!list.length"
      class="p-6 text-center text-ink-2"
    >
      {{ tab === "archive" ? t("notifications.inbox.emptyArchive") : t("notifications.inbox.emptyCurrent") }}
    </p>
    <ul
      v-else
      class="flex flex-col divide-y divide-line"
    >
      <li
        v-for="letter in list"
        :key="letter.id"
        class="flex items-center gap-3 px-2 py-2.5"
      >
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-3 rounded-control text-left focus-visible:outline-2 focus-visible:outline-primary"
          @click="store.show(letter)"
        >
          <LetterIcon
            :sealed="!letter.readAt"
            :size="36"
          />
          <span class="min-w-0">
            <span
              class="block truncate"
              :class="!letter.readAt && 'font-semibold text-heading'"
            >
              <span
                v-if="!letter.readAt"
                class="sr-only"
              >{{ t("notifications.inbox.unread") }}</span>
              {{ textOf(letter).title }}
            </span>
            <span
              class="meta"
              :title="date(letter.createdAt, 'dateTime')"
            >{{ t("notifications.letter.fromWhen", { from: textOf(letter).from, when: relative(letter.createdAt) }) }}</span>
          </span>
        </button>
        <BaseButton
          v-if="letter.archivedAt"
          variant="ghost"
          size="sm"
          icon="ui-refresh"
          :disabled="busy !== null"
          @click="restore(letter)"
        >
          {{ t("notifications.letter.restore") }}
        </BaseButton>
      </li>
    </ul>
    <div
      v-if="letters.hasNextPage.value"
      class="flex justify-center p-2"
    >
      <BaseButton
        size="md"
        :disabled="letters.isFetchingNextPage.value"
        @click="letters.fetchNextPage()"
      >
        {{ t("notifications.inbox.loadMore") }}
      </BaseButton>
    </div>
  </section>
  <InfoNote
    v-if="failure"
    tone="danger"
    announce
    class="mt-3"
  >
    {{ failure }}
  </InfoNote>
</template>

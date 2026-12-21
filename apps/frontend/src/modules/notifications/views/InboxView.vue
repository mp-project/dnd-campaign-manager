<script setup lang="ts">
/**
 * The inbox (`/konto/postfach`, archive at `/konto/postfach/archiv`): every own letter, newest
 * first, page after page, with the open one (`?brief=<id>`) large beside the list; on narrow
 * screens the letter takes the list's place. Push messages lead here.
 */
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

import { useLetterActions } from "../actions";
import type { Letter, LetterTab } from "../api";
import LetterActions from "../components/LetterActions.vue";
import LetterIcon from "../components/LetterIcon.vue";
import LetterRow from "../components/LetterRow.vue";
import LetterView from "../components/LetterView.vue";
import { lettersQuery, unreadLettersQuery } from "../queries";
import { useReadyLetters } from "../ready";

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const { busy, failure, markRead, readAll, archive, restore, remove } = useLetterActions();

const tab = computed<LetterTab>(() => (route.name === "inbox-archive" ? "archive" : "current"));
const letters = useInfiniteQuery(computed(() => lettersQuery(tab.value)));
const unread = useQuery(unreadLettersQuery);
const list = useReadyLetters(
  computed<Letter[]>(() => letters.data.value?.pages.flatMap((page) => page.data) ?? []),
  useQueryClient(),
);
const opened = computed(() => list.value.find((letter) => letter.id === route.query.brief) ?? null);

const tabs = computed<TabItem[]>(() => [
  { id: "current", label: t("notifications.inbox.current"), icon: "ui-mail", to: { name: "inbox" } },
  { id: "archive", label: t("notifications.inbox.archive"), icon: "orig-truhe", to: { name: "inbox-archive" } },
]);

/** The first letter is a step in the browser's history (back leads to the list), the next ones take its place. */
function open(letter: Letter): void {
  const to = { query: { ...route.query, brief: letter.id } };
  void (opened.value ? router.replace(to) : router.push(to));
}

function close(): void {
  void router.replace({ query: { ...route.query, brief: undefined } });
}

async function putAway(letter: Letter, action: (letter: Letter) => Promise<boolean>): Promise<void> {
  const open = opened.value?.id === letter.id;
  if ((await action(letter)) && open) close();
}
</script>

<template>
  <PageHeader
    :title="t('notifications.inbox.title')"
    icon="ui-mail"
    :subtitle="t('notifications.inbox.subtitle')"
    :breadcrumb="[{ label: t('notifications.inbox.breadcrumb'), to: '/dashboard' }, { label: t('notifications.inbox.title') }]"
    :class="opened && 'max-lg:hidden'"
  />
  <TabNav
    :tabs="tabs"
    :label="t('notifications.inbox.tabs')"
    :class="opened && 'max-lg:hidden'"
  />

  <InfoNote
    v-if="failure"
    tone="danger"
    announce
    class="mt-3"
  >
    {{ failure }}
  </InfoNote>

  <div class="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(20rem,2fr)_3fr]">
    <section
      class="card p-2"
      :class="opened && 'max-lg:hidden'"
      :aria-label="t('notifications.inbox.list')"
    >
      <div
        v-if="tab === 'current' && unread.data.value?.unread"
        class="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-line px-2 pb-2"
      >
        <span class="text-[0.9375rem] text-ink-2">{{ t("notifications.inbox.unreadCount", unread.data.value.unread, { count: unread.data.value.unread }) }}</span>
        <BaseButton
          variant="ghost"
          size="sm"
          icon="ui-check"
          :disabled="busy !== null"
          data-track="notifications.inbox.readAll"
          @click="readAll()"
        >
          {{ t("notifications.inbox.readAll") }}
        </BaseButton>
      </div>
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
        class="flex flex-col gap-1"
      >
        <LetterRow
          v-for="letter in list"
          :key="letter.id"
          :letter="letter"
          :active="opened?.id === letter.id"
          :busy="busy !== null"
          @open="open(letter)"
          @archive="putAway(letter, archive)"
          @restore="putAway(letter, restore)"
          @answered="markRead(letter)"
        />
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

    <section
      v-if="opened"
      class="card p-4 md:p-7 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"
      :aria-label="t('notifications.inbox.openLetter')"
    >
      <BaseButton
        variant="ghost"
        size="sm"
        icon="aktion-zurueck"
        class="mb-3 lg:hidden"
        @click="close"
      >
        {{ t("notifications.inbox.back") }}
      </BaseButton>
      <LetterView :letter="opened" />
      <LetterActions
        class="mt-7 border-t border-line pt-4"
        :letter="opened"
        :busy="busy !== null"
        @archive="putAway(opened, archive)"
        @restore="putAway(opened, restore)"
        @remove="putAway(opened, remove)"
      />
    </section>
    <section
      v-else-if="list.length"
      class="card hidden min-h-80 flex-col items-center justify-center gap-3 p-8 text-center text-ink-2 lg:sticky lg:top-4 lg:flex"
    >
      <LetterIcon
        :sealed="!!unread.data.value?.unread"
        :size="84"
      />
      <p>{{ t("notifications.inbox.choose") }}</p>
    </section>
  </div>
</template>

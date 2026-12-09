<script setup lang="ts">
/**
 * "Laufende Quests" on the campaign's overview (game master and player view alike): the quests that
 * are offered or accepted, as far as the viewer reads them (players: the shared ones), with state and
 * goals reached, each opening its dialog on the quest list; a link leads to every quest.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

import { QUEST_STATE_LOOK } from "../model";
import { questsQuery } from "../queries";

const props = defineProps<{ campaignId: string }>();

const { t } = useAppI18n();
const route = useRoute();

/** At most this many; the link leads to the rest. */
const SHOWN = 5;
const RUNNING = ["ACCEPTED", "OFFERED"] as const;

const quests = useQuery(computed(() => questsQuery(props.campaignId)));
/** Accepted ones first (the group works on them), then offered ones; main quests before others, by name. */
const running = computed(() =>
  (quests.data.value ?? [])
    .filter((quest) => (RUNNING as readonly string[]).includes(quest.state))
    .sort(
      (left, right) =>
        RUNNING.indexOf(left.state as (typeof RUNNING)[number]) - RUNNING.indexOf(right.state as (typeof RUNNING)[number]) ||
        Number(right.type === "MAIN") - Number(left.type === "MAIN") ||
        left.name.localeCompare(right.name),
    ),
);

const player = computed(() => route.meta.area === "player");
const listRoute = computed(() => ({ name: player.value ? "player-quests" : "campaign-quests", params: { campaign: route.params.campaign } }));
const questRoute = (questId: string) => ({
  name: player.value ? "player-quests-quest" : "campaign-quests-quest",
  params: { campaign: route.params.campaign, quest: toRefSegment(questId) },
});
</script>

<template>
  <SectionCard
    :title="t('quests.active.title')"
    icon="nav-quests"
  >
    <template #header-actions>
      <BaseButton
        size="sm"
        variant="ghost"
        :to="listRoute"
      >
        {{ t("quests.active.all") }}
      </BaseButton>
    </template>
    <SkeletonSwitch
      v-if="quests.isPending.value"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="2"
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <InfoNote
      v-else-if="quests.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(quests.error.value)) }}
    </InfoNote>
    <p
      v-else-if="running.length === 0"
      class="text-ink-2"
    >
      {{ player ? t("quests.active.emptyPlayer") : t("quests.active.empty") }}
    </p>
    <ul
      v-else
      class="flex flex-col divide-y divide-line"
    >
      <li
        v-for="quest in running.slice(0, SHOWN)"
        :key="quest.id"
        class="flex items-center gap-3 py-2.5"
      >
        <Icon
          name="nav-quests"
          :size="20"
          class="shrink-0 text-gold"
        />
        <span class="min-w-0 flex-1">
          <RouterLink
            :to="questRoute(quest.id)"
            class="name-link block truncate"
          >{{ quest.name }}</RouterLink>
          <span
            v-if="quest.progress.total"
            class="meta block"
          >{{ t("quests.progress", { done: quest.progress.done, total: quest.progress.total }) }}</span>
        </span>
        <Badge
          :tone="QUEST_STATE_LOOK[quest.state].tone"
          :icon="QUEST_STATE_LOOK[quest.state].icon"
        >
          <!-- i18n-dynamic: quests.states.* -->
          {{ t(`quests.states.${quest.state}`) }}
        </Badge>
      </li>
    </ul>
    <p
      v-if="running.length > SHOWN"
      class="meta mt-2"
    >
      {{ t("quests.active.more", { count: running.length - SHOWN }) }}
    </p>
  </SectionCard>
</template>

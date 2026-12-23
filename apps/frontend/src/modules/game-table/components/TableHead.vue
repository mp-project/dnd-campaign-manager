<script setup lang="ts">
/**
 * The game table's head on navy: back to the campaign, live or paused, session and current scene, the
 * clock, pausing and ending, and behind the menu taking the last change of scene back, who is there, the players' board as
 * a window of its own (second screen), the campaign through a player's eyes and taking the start back. Then the
 * modules' parts of every top bar (search, letters, music). Phones get a second line for clock and parts.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import IconButton from "@/components/base/IconButton.vue";
import ConnectionStatus from "@/components/layout/ConnectionStatus.vue";
import ShellParts from "@/components/layout/ShellParts.vue";
import WingSeal from "@/components/layout/WingSeal.vue";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import { useViewAsActions } from "@/modules/campaign-memberships/viewAs";
import type { SessionListItem } from "@/modules/sessions/api";
import SessionCloseDialog from "@/modules/sessions/components/SessionCloseDialog.vue";
import { sessionsQuery } from "@/modules/sessions/queries";

import { useGameTableActions, useSessionClock } from "../actions";
import { pauseGameTable, takeSceneBack } from "../api";
import { clockText } from "../model";
import { openedGameTableQuery } from "../queries";
import BoardStatus from "./BoardStatus.vue";
import PresentDialog from "./PresentDialog.vue";
import WithdrawStartDialog from "./WithdrawStartDialog.vue";

type FullItem = Extract<SessionListItem, { view: "FULL" }>;

const { t } = useAppI18n();
const { campaign, campaignId } = useCurrentCampaign();
const actions = useGameTableActions(() => campaignId.value ?? "");
const table = useCampaignQuery(campaignId, openedGameTableQuery);
const sessions = useCampaignQuery(campaignId, (id) => sessionsQuery(id));
const members = useCampaignQuery(campaignId, membersQuery);
const viewAs = useViewAsActions();
const players = computed(() => (members.data.value?.data ?? []).filter((member) => member.role === "PLAYER" && !member.isOwner));

const running = computed(() => table.data.value?.session ?? null);
const scene = computed(() => table.data.value?.visits.find((visit) => visit.id === table.data.value?.scene?.visitId)?.sectionName ?? null);
const elapsed = useSessionClock(() => running.value);
const home = computed(() => (campaign.value ? campaignHomePath(campaign.value) : "/dashboard"));

const asking = ref<"present" | "withdraw" | null>(null);
/** The session being ended; kept apart from the running one, so the dialog can go on to the experience. */
const ending = ref<FullItem | null>(null);
const runningItem = computed(() => {
  const found = sessions.data.value?.find((session) => session.id === running.value?.id);
  return found?.view === "FULL" ? found : null;
});

const toggle = () => void actions.run((id) => pauseGameTable(id, !running.value?.pausedAt));
const visitId = computed(() => table.data.value?.scene?.visitId ?? null);
const menu = computed<DropdownItem[]>(() => [
  ...(visitId.value
    ? [{ label: t("game-table.path.takeBack"), icon: "ui-refresh" as const, action: () => void actions.run((id) => takeSceneBack(id, visitId.value)) }]
    : []),
  { label: t("game-table.present.change"), icon: "nav-gruppe", action: () => (asking.value = "present") },
  {
    label: t("game-table.board.presentation"),
    icon: "aktion-vollbild",
    track: "game-table.board.present",
    action: () => campaign.value && viewAs.present(campaign.value),
  },
  ...(players.value.length ? [{ heading: t("game-table.board.viewAs") }] : []),
  ...players.value.map((member) => ({
    label: member.displayName,
    icon: "ui-eye" as const,
    track: "view-as.open",
    action: () => campaign.value && viewAs.open(campaign.value, member.userId, "player-board"),
  })),
  { divider: true },
  { label: t("game-table.run.withdraw"), icon: "aktion-zurueck", action: () => (asking.value = "withdraw") },
]);
</script>

<template>
  <header class="shrink-0 border-b border-navy-line bg-navy-900 text-parchment">
    <div class="flex min-h-16 flex-wrap items-center gap-x-3 px-3 md:flex-nowrap md:px-5">
      <RouterLink
        :to="home"
        class="flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-navy-800"
        :aria-label="t('game-table.head.back')"
        :title="t('game-table.head.back')"
      >
        <WingSeal :size="36" />
      </RouterLink>
      <div class="min-w-0 flex-1 py-2">
        <p class="flex items-center gap-2 truncate text-[0.8125rem] text-parchment/80">
          <span
            v-if="running"
            class="inline-flex shrink-0 items-center gap-1.5 font-semibold text-gold-light"
          >
            <span
              class="size-2 rounded-full"
              :class="running.pausedAt ? 'bg-parchment/60' : 'bg-gold-light motion-safe:animate-pulse'"
              aria-hidden="true"
            />{{ running.pausedAt ? t("game-table.run.paused") : t("game-table.run.live") }}
          </span>
          <span class="truncate">{{ running ? t("game-table.head.session", { number: running.number, name: running.name }) : campaign?.name }}</span>
        </p>
        <p class="truncate font-heading text-[1.0625rem] font-bold">
          {{ running ? (scene ?? t("game-table.free.title")) : t("game-table.nav.table") }}
        </p>
      </div>
      <div
        v-if="running"
        class="flex shrink-0 items-center gap-2"
      >
        <BoardStatus
          class="max-sm:hidden"
          :board="table.data.value?.board ?? null"
          :actions="actions"
        />
        <span
          class="num hidden font-heading text-[1.25rem] font-bold md:inline"
          :aria-label="t('game-table.run.clock')"
        >{{ clockText(elapsed) }}</span>
        <IconButton
          variant="outline-gold"
          size="md"
          :icon="running.pausedAt ? 'ui-play' : 'ui-pause'"
          :label="running.pausedAt ? t('game-table.run.resume') : t('game-table.run.pause')"
          :loading="actions.busy.value"
          @click="toggle"
        />
        <BaseButton
          v-if="runningItem"
          variant="primary"
          size="md"
          icon="ui-flag"
          class="max-md:hidden!"
          @click="ending = runningItem"
        >
          {{ t("game-table.run.end") }}
        </BaseButton>
        <IconButton
          v-if="runningItem"
          variant="primary"
          size="md"
          icon="ui-flag"
          :label="t('game-table.run.end')"
          class="md:hidden!"
          @click="ending = runningItem"
        />
        <DropdownMenu
          :items="menu"
          dark
        >
          <template #trigger="{ toggle: toggleMenu, open }">
            <IconButton
              variant="outline-gold"
              size="md"
              icon="aktion-mehr"
              :label="t('game-table.head.menu')"
              :aria-expanded="open"
              aria-haspopup="menu"
              @click="toggleMenu"
            />
          </template>
        </DropdownMenu>
      </div>
      <div class="flex shrink-0 items-center gap-1 max-md:w-full max-md:border-t max-md:border-navy-line max-md:py-1">
        <span
          v-if="running"
          class="num font-heading text-[1.125rem] font-bold md:hidden"
          :aria-label="t('game-table.run.clock')"
        >{{ clockText(elapsed) }}</span>
        <span class="ml-auto flex items-center gap-1">
          <ConnectionStatus compact="mobile" />
          <ShellParts place="header" />
        </span>
      </div>
    </div>
    <template v-if="campaignId">
      <PresentDialog
        v-if="asking === 'present' && running"
        :campaign-id="campaignId"
        :present-user-ids="running.presentUserIds"
        @close="asking = null"
      />
      <WithdrawStartDialog
        v-if="asking === 'withdraw'"
        :campaign-id="campaignId"
        @close="asking = null"
      />
      <SessionCloseDialog
        v-if="ending"
        :campaign-id="campaignId"
        :session="ending"
        @close="ending = null"
      />
    </template>
  </header>
</template>

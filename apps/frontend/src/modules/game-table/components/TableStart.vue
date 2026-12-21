<script setup lang="ts">
/** The game table while no session runs: the next sessions to start, or planning one, and what the table is for. */
import { toRefSegment } from "@dnd/contracts";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import type { SessionListItem } from "@/modules/sessions/api";
import SessionDateSheet from "@/modules/sessions/components/SessionDateSheet.vue";
import { useSessionFormat } from "@/modules/sessions/format";
import { aheadOf } from "@/modules/sessions/model";
import { sessionsQuery } from "@/modules/sessions/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import SessionStartDialog from "./SessionStartDialog.vue";

type FullItem = Extract<SessionListItem, { view: "FULL" }>;

const props = defineProps<{ campaignId: string }>();

const SHOWN = 3;
const { t } = useAppI18n();
const { can } = useCan();
const { campaign, segment } = useCurrentCampaign();
const format = useSessionFormat();
const sessions = useCampaignQuery(() => props.campaignId, (id) => sessionsQuery(id));
const next = computed(() =>
  aheadOf(sessions.data.value ?? [])
    .filter((session): session is FullItem => session.view === "FULL")
    .slice(0, SHOWN),
);
const params = computed(() => ({ campaign: segment.value ?? "" }));
const starting = ref<FullItem | null>(null);
</script>

<template>
  <div class="mx-auto grid max-w-2xl gap-6 py-6">
    <header class="grid justify-items-center gap-2 text-center">
      <Icon
        name="nav-spielbrett"
        :size="48"
        class="text-brand"
      />
      <h1 class="page-title">
        {{ t("game-table.idle.title") }}
      </h1>
      <p class="text-ink-2">
        {{ t("game-table.idle.text") }}
      </p>
    </header>
    <CampaignReadOnlyNote />
    <SkeletonSwitch :loading="sessions.isPending.value">
      <template #skeleton>
        <ListSkeleton :rows="2" />
      </template>
      <EmptyState
        v-if="!next.length"
        icon="nav-sessions"
        :text="t('game-table.idle.none')"
      >
        <template #action>
          <BaseButton
            v-if="can('sessions.create') && !campaign?.readOnly"
            variant="primary"
            icon="aktion-hinzufuegen"
            :to="{ name: 'campaign-sessions-new', params }"
          >
            {{ t("sessions.create") }}
          </BaseButton>
        </template>
      </EmptyState>
      <ul
        v-else
        class="grid gap-3"
      >
        <li
          v-for="(session, index) in next"
          :key="session.id"
          class="card flex flex-wrap items-center gap-4 p-4"
        >
          <SessionDateSheet
            :starts-at="session.startsAt"
            :highlight="index === 0"
          />
          <div class="min-w-0 flex-1 basis-48">
            <p class="eyebrow text-gold">
              {{ format.label(session) }}
            </p>
            <RouterLink
              :to="{ name: 'campaign-sessions-session', params: { ...params, session: toRefSegment(session.id) } }"
              class="font-heading text-[1.125rem] font-bold text-heading hover:underline"
            >
              {{ session.name }}
            </RouterLink>
            <p class="meta">
              {{ format.when(session) }}
            </p>
          </div>
          <BaseButton
            v-if="!campaign?.readOnly"
            :variant="index === 0 ? 'primary' : 'secondary'"
            icon="ui-play"
            @click="starting = session"
          >
            {{ t("game-table.run.start") }}
          </BaseButton>
        </li>
      </ul>
    </SkeletonSwitch>
    <SessionStartDialog
      v-if="starting"
      :campaign-id="campaignId"
      :session="starting"
      @close="starting = null"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * The campaign's game evenings. Game master and editors (`/k/<campaign>/sessions`): every session,
 * drafts included, with "Session planen" and each session's menu (edit, invite, remind the open
 * ones, calendar, call off, archive; archived ones behind "Archivierte anzeigen", restorable).
 * Players (`/k/<campaign>/spiel/sessions`): the sessions they are invited to, answering right on the
 * card. Upcoming sessions come first, soonest first, as cards with a calendar sheet, time, place and
 * the answers and, once the evening is here, the way to start it or to the game table; past, played and called-off ones below as a chronicle, newest first (a played one
 * with duration, recap and who came; players read that only once the game master shared it).
 */
import { toRefSegment } from "@dnd/contracts";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentMentions } from "@/core/content/contentMentions";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useEntryRoute } from "@/core/ui/contentWindow";
import { useCan } from "@/core/permissions/useCan";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import SessionRunBar from "@/modules/game-table/components/SessionRunBar.vue";
import SessionStartDialog from "@/modules/game-table/components/SessionStartDialog.vue";

import { useSessionActions } from "../actions";
import type { SessionListItem } from "../api";
import SessionAnswerButtons from "../components/SessionAnswerButtons.vue";
import SessionCloseDialog from "../components/SessionCloseDialog.vue";
import SessionConfirmDialog from "../components/SessionConfirmDialog.vue";
import SessionDateSheet from "../components/SessionDateSheet.vue";
import { useSessionFormat } from "../format";
import { aheadOf, ANSWER_LOOK, answerCounts, canAnswer, nextChangeOf, STATE_LOOK } from "../model";
import { useParticipantNames } from "../participants";
import { sessionsQuery } from "../queries";

// i18n-dynamic: sessions.states.*, sessions.answer.*
const { t } = useAppI18n();
const route = useRoute();
const { can } = useCan();
const me = useMe();
const { campaign, campaignId, segment } = useCurrentCampaign();
const format = useSessionFormat();
const { list } = useFormat();
// Mentions in recap and protocol show current names and open their content.
provideContentMentions(campaignId, () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })));
const actions = useSessionActions(() => campaignId.value);
const names = useParticipantNames(() => campaignId.value);

const player = computed(() => route.meta.area === "player");
const writable = computed(() => !player.value && !campaign.value?.readOnly);
const archived = ref(false);
const sessions = useCampaignQuery(campaignId, (id) => sessionsQuery(id, archived.value));

const now = ref(Date.now());
const upcoming = computed(() => aheadOf(sessions.data.value ?? [], now.value));

/**
 * Looks at the sessions again when the next one starts (no more answers, "Abschließen") or stops
 * being due: nothing from the server says that time came. At most a day, the longest wait needed.
 */
let changeTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  upcoming,
  (sessionsAhead) => {
    clearTimeout(changeTimer);
    const next = nextChangeOf(sessionsAhead, Date.now());
    if (next === null) return;
    changeTimer = setTimeout(() => (now.value = Date.now()), Math.min(next - Date.now(), 24 * 60 * 60 * 1000) + 1000);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(changeTimer));
const past = computed(() => (sessions.data.value ?? []).filter((session) => !upcoming.value.includes(session)));

const params = computed(() => ({ campaign: segment.value ?? "" }));
const viewRoute = (session: { id: string }) => ({
  name: player.value ? "player-sessions-session" : "campaign-sessions-session",
  params: { ...params.value, session: toRefSegment(session.id) },
});
const editRoute = (session: { id: string }) => ({
  name: "campaign-sessions-edit",
  params: { ...params.value, session: toRefSegment(session.id) },
});
const tableRoute = computed(() => ({ name: "game-table", params: params.value }));
const entryRoute = useEntryRoute(viewRoute, editRoute);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("sessions.title") },
]);

const menu = (session: SessionListItem) =>
  actions.menu(session, { view: viewRoute(session), edit: editRoute(session), table: tableRoute.value, writable: writable.value });
const answerable = (session: SessionListItem) => canAnswer(session, me.data.value?.id ?? null, !!campaign.value?.readOnly);
</script>

<template>
  <ListPageHeader
    :title="t('sessions.title')"
    icon="nav-sessions"
    :subtitle="player ? t('sessions.playerSubtitle') : t('sessions.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('sessions.create') && !archived ? t('sessions.create') : undefined"
    :create-to="{ name: 'campaign-sessions-new', params }"
  />

  <CampaignReadOnlyNote
    v-if="!player"
    class="mb-4"
  />

  <InfoNote
    v-if="sessions.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(sessions.error.value)) }}
  </InfoNote>
  <SkeletonSwitch
    v-else
    :loading="sessions.isPending.value"
  >
    <template #skeleton>
      <ListSkeleton :rows="3" />
    </template>
    <div class="grid gap-8">
      <InfoNote v-if="archived">
        {{ t("sessions.archivedNote") }}
      </InfoNote>

      <section
        v-if="!archived"
        class="grid gap-3"
        aria-labelledby="sessions-upcoming"
      >
        <h2
          id="sessions-upcoming"
          class="border-b border-line pb-2 font-heading text-[1.25rem] font-semibold text-heading"
        >
          {{ t("sessions.upcoming") }}
        </h2>
        <EmptyState
          v-if="!upcoming.length"
          icon="nav-sessions"
          :text="player ? t('sessions.emptyPlayer') : t('sessions.empty')"
          compact
        />
        <ul
          v-else
          class="grid gap-3"
        >
          <li
            v-for="(session, index) in upcoming"
            :key="session.id"
            class="card relative flex flex-col gap-3 p-4 @container md:flex-row md:items-start"
          >
            <SessionDateSheet
              :starts-at="session.startsAt"
              :highlight="index === 0 && (session.state === 'INVITED' || session.state === 'RUNNING')"
            />
            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="eyebrow text-gold">{{ format.label(session) }}</span>
                <Badge
                  v-if="session.state !== 'INVITED'"
                  :tone="STATE_LOOK[session.state].tone"
                  :icon="STATE_LOOK[session.state].icon"
                >
                  {{ t(`sessions.states.${session.state}`) }}
                </Badge>
              </div>
              <RouterLink
                :to="entryRoute(session)"
                class="font-heading text-[1.25rem] font-bold text-heading hover:underline"
              >
                {{ session.name }}
              </RouterLink>
              <p class="flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem] text-ink-2">
                <span class="num inline-flex items-center gap-1.5"><Icon
                  name="ui-clock"
                  :size="16"
                />{{ format.when(session) }}</span>
                <span class="inline-flex items-center gap-1.5"><Icon
                  :name="session.mode === 'ONLINE' ? 'ui-globe' : 'ui-pin'"
                  :size="16"
                />{{ format.where(session) }}</span>
              </p>
              <p
                v-if="session.summary"
                class="text-ink-2"
              >
                {{ session.summary }}
              </p>
              <div
                v-if="session.state === 'INVITED' && session.participantIds.length"
                class="flex flex-wrap gap-1.5"
                :aria-label="t('sessions.counts', answerCounts(session))"
              >
                <Badge
                  v-for="entry in session.participantIds.map((userId) => ({ userId, response: session.answers.find((answer) => answer.userId === userId)?.response ?? null }))"
                  :key="entry.userId"
                  :tone="ANSWER_LOOK[entry.response ?? 'OPEN'].tone"
                  :icon="ANSWER_LOOK[entry.response ?? 'OPEN'].icon"
                >
                  {{ names.nameOf(entry.userId) }}<span class="sr-only">: {{ t(`sessions.answer.${entry.response ?? "OPEN"}`) }}</span>
                </Badge>
              </div>
              <SessionAnswerButtons
                v-if="answerable(session)"
                :current="session.ownResponse"
                :busy="actions.busy.value"
                @answer="(response) => actions.answer(session, response)"
              />
              <SessionRunBar
                v-if="writable && session.view === 'FULL'"
                :campaign-id="campaignId!"
                :session="session"
                @start="actions.starting.value = session"
                @end="actions.closing.value = session"
              />
            </div>
            <!-- Phones: in the card's corner beside the date sheet, not alone below the buttons. -->
            <span class="absolute top-3 right-3 md:static">
              <DropdownMenu
                :items="menu(session)"
                :label="t('sessions.actions.menu', { name: session.name })"
              />
            </span>
          </li>
        </ul>
      </section>

      <section
        v-if="past.length || archived"
        class="grid gap-3"
        aria-labelledby="sessions-past"
      >
        <h2
          id="sessions-past"
          class="border-b border-line pb-2 font-heading text-[1.25rem] font-semibold text-heading"
        >
          {{ archived ? t("sessions.archivedTitle") : t("sessions.past") }}
        </h2>
        <EmptyState
          v-if="!past.length"
          icon="orig-truhe"
          :text="t('sessions.emptyArchived')"
          compact
        />
        <ul
          v-else
          class="flex flex-col divide-y divide-line rounded-card border border-line bg-parchment-card"
        >
          <li
            v-for="session in past"
            :key="session.id"
            class="flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-3 md:flex-nowrap"
          >
            <span class="num w-24 shrink-0 text-[0.875rem] text-ink-2">{{ format.label(session) }}</span>
            <!-- Phones: the text below label and badges across the whole row, else it is squeezed between them. -->
            <div class="order-last min-w-0 basis-full md:order-none md:basis-auto md:flex-1">
              <RouterLink
                :to="entryRoute(session)"
                class="font-bold text-heading hover:underline"
              >
                {{ session.name }}
              </RouterLink>
              <p class="meta num">
                {{ format.when(session) }}<template v-if="session.played">
                  · {{ format.played(session.played) }}
                </template>
              </p>
              <SafeHtml
                v-if="session.played?.recapHtml"
                class="mt-1 line-clamp-3 text-[0.9375rem]"
                :html="session.played.recapHtml"
              />
              <p
                v-if="session.played?.attendeeIds.length"
                class="meta mt-1"
              >
                {{ t("sessions.attended", { names: list(session.played.attendeeIds.map(names.nameOf)) }) }}
              </p>
            </div>
            <span class="ms-auto flex shrink-0 flex-wrap items-start justify-end gap-2 md:ms-0">
              <Badge
                v-if="session.view === 'FULL' && session.state === 'PLAYED'"
                :tone="session.protocolShared ? 'info' : 'neutral'"
                :icon="session.protocolShared ? 'ui-users' : 'ui-eye-off'"
              >
                {{ session.protocolShared ? t("sessions.protocolShared") : t("sessions.protocolPrivate") }}
              </Badge>
              <Badge
                v-if="session.state !== 'INVITED' && session.state !== 'DRAFT'"
                :tone="STATE_LOOK[session.state].tone"
                :icon="STATE_LOOK[session.state].icon"
              >
                {{ t(`sessions.states.${session.state}`) }}
              </Badge>
              <StatusBadge
                v-if="session.view === 'FULL' && session.status === 'ARCHIVED'"
                :status="session.status"
              />
              <DropdownMenu
                :items="menu(session)"
                :label="t('sessions.actions.menu', { name: session.name })"
              />
            </span>
          </li>
        </ul>
      </section>

      <div v-if="!player && can('sessions.restore')">
        <BaseButton
          variant="ghost"
          :icon="archived ? 'aktion-zurueck' : 'orig-truhe'"
          @click="archived = !archived"
        >
          {{ archived ? t("sessions.showActive") : t("sessions.showArchived") }}
        </BaseButton>
      </div>
    </div>
  </SkeletonSwitch>

  <SessionConfirmDialog :actions="actions" />
  <SessionCloseDialog
    v-if="actions.closing.value && campaignId"
    :campaign-id="campaignId"
    :session="actions.closing.value"
    @close="actions.closing.value = null"
  />

  <SessionStartDialog
    v-if="actions.starting.value && campaignId"
    :campaign-id="campaignId"
    :session="actions.starting.value"
    @close="actions.starting.value = null"
  />

  <RouterView :key="$route.fullPath" />
</template>

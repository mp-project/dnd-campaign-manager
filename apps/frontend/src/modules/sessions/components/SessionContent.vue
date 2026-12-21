<script setup lang="ts">
/**
 * One session to look at, in the view the viewer gets: number, state, day and time, place, the reply
 * date; for an invited participant their own answer; the game master's message and the announcement;
 * who is invited with their answers; for game master and editors the agenda, the scene it starts
 * at and the prepared content (each opening its own view), starting it and, while it runs, the game
 * table (`SessionRunBar`). The calendar file for everybody. Shared
 * by the list's dialog, peeks and pinned windows.
 */
import { computed, ref, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { provideContentMentions } from "@/core/content/contentMentions";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useCurrentCampaign } from "@/core/campaign/campaign";

import SessionChronicle from "@/modules/chronicle/components/SessionChronicle.vue";
import SessionRunBar from "@/modules/game-table/components/SessionRunBar.vue";
import SessionStartDialog from "@/modules/game-table/components/SessionStartDialog.vue";

import { useSessionActions } from "../actions";
import { useSessionFormat } from "../format";
import { ANSWER_LOOK, answerCounts, answersOf, canAnswer, canClose, dueUntil, isUpcoming, STATE_LOOK } from "../model";
import { sessionQuery } from "../queries";
import { useParticipantNames } from "../participants";
import SessionAnswerButtons from "./SessionAnswerButtons.vue";
import SessionCloseDialog from "./SessionCloseDialog.vue";
import SessionConfirmDialog from "./SessionConfirmDialog.vue";
import SessionDateSheet from "./SessionDateSheet.vue";

const props = defineProps<{
  campaignId: string;
  sessionId: string;
}>();

// i18n-dynamic: sessions.states.*, sessions.answer.*
const { t } = useAppI18n();
const sectionId = useId();
const { date, list } = useFormat();
const { can } = useCan();
const { campaign } = useCurrentCampaign();
const format = useSessionFormat();
const opener = useContentOpener();
const me = useMe();
const actions = useSessionActions(() => props.campaignId);
// Mentions in recap and protocol show current names and open their content.
provideContentMentions(() => props.campaignId, () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })));
const query = useCampaignQuery(() => props.campaignId, (id) => sessionQuery(id, props.sessionId));
const session = computed(() => query.data.value);
const full = computed(() => (session.value?.view === "FULL" ? session.value : null));
const names = useParticipantNames(() => props.campaignId);

const answers = computed(() => (session.value ? answersOf(session.value) : []));
const counts = computed(() => (session.value ? answerCounts(session.value) : null));
const answerable = computed(() => !!session.value && canAnswer(session.value, me.data.value?.id ?? null, !!campaign.value?.readOnly));

/** Named content of the full view, opening where the viewer may. */
const refOf = (assetId: string | null) => (assetId ? (full.value?.references.find((entry) => entry.assetId === assetId) ?? null) : null);
const openerOf = (assetId: string, assetType: string) => {
  const asset = { id: assetId, assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
const startScene = computed(() => refOf(full.value?.startSectionAssetId ?? null));
/** Game master and editors close a session that took place, right here. */
const closable = computed(
  () => !!full.value && full.value.status !== "ARCHIVED" && !campaign.value?.readOnly && can("sessions.close") && canClose(full.value),
);
const closing = ref(false);
/** While the session can still be started at the game table, starting it is the main action. */
const startable = computed(() => !!full.value && can("gameTable.run") && dueUntil(full.value) > Date.now());
/** A draft still to be sent: the toast after saving asks for exactly that, so it is offered right here. */
const invitable = computed(
  () => !!full.value && full.value.state === "DRAFT" && full.value.participantIds.length > 0 && full.value.status !== "ARCHIVED" && !campaign.value?.readOnly && can("sessions.invite") && isUpcoming(full.value),
);
const prepared = computed(() => (full.value?.preparedAssetIds ?? []).map(refOf).filter((entry) => entry !== null));
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid content-start gap-3">
          <Skeleton
            shape="text"
            :lines="2"
          />
          <Skeleton
            shape="block"
            height="6rem"
          />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <div
        v-else-if="session"
        class="grid gap-6"
      >
        <div class="flex items-start gap-4">
          <SessionDateSheet
            :starts-at="session.startsAt"
            :highlight="session.state === 'INVITED' || session.state === 'RUNNING'"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <p class="eyebrow flex flex-wrap items-center gap-1.5 text-gold">
              <Icon
                name="nav-sessions"
                :size="16"
              />
              {{ format.label(session) }}
            </p>
            <div class="flex flex-wrap gap-2">
              <Badge
                :tone="STATE_LOOK[session.state].tone"
                :icon="STATE_LOOK[session.state].icon"
              >
                {{ t(`sessions.states.${session.state}`) }}
              </Badge>
              <StatusBadge
                v-if="full && full.status !== 'ACTIVE'"
                :status="full.status"
              />
            </div>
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
              v-if="session.replyBy && session.state === 'INVITED'"
              class="meta"
            >
              {{ t("sessions.dialog.replyBy", { date: date(session.replyBy, "dateTime") }) }}
            </p>
          </div>
        </div>

        <p
          v-if="session.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ session.summary }}
        </p>

        <InfoNote
          v-if="session.state === 'CANCELLED'"
          tone="danger"
        >
          {{ t("sessions.dialog.cancelled") }}
        </InfoNote>
        <InfoNote
          v-else-if="session.state === 'DRAFT' && !invitable && !closable"
        >
          {{ t(session.participantIds.length > 0 ? "sessions.dialog.draft" : "sessions.dialog.draftNobody") }}
        </InfoNote>

        <section
          v-if="session.played"
          class="grid gap-3"
          :aria-labelledby="`${sectionId}-played`"
        >
          <h3
            :id="`${sectionId}-played`"
            class="dialog-heading flex flex-wrap items-baseline justify-between gap-2"
          >
            {{ t("sessions.dialog.played") }}
            <span class="num text-[0.875rem] font-normal text-ink-2">{{ format.played(session.played) }}</span>
          </h3>
          <InfoNote v-if="full && !full.protocolShared">
            {{ t("sessions.dialog.protocolPrivate") }}
          </InfoNote>
          <p v-if="session.played.attendeeIds.length">
            {{ t("sessions.attended", { names: list(session.played.attendeeIds.map(names.nameOf)) }) }}
          </p>
          <SafeHtml
            v-if="session.played.recapHtml"
            class="font-heading text-[1.0625rem] italic"
            :html="session.played.recapHtml"
          />
          <SafeHtml
            v-if="session.played.protocolHtml"
            :html="session.played.protocolHtml"
          />
          <p
            v-if="!session.played.recapHtml && !session.played.protocolHtml"
            class="text-ink-2"
          >
            {{ t("sessions.dialog.noProtocol") }}
          </p>
        </section>
        <SessionChronicle
          v-if="session.state !== 'CANCELLED' && (session.state === 'RUNNING' || !isUpcoming(session))"
          :campaign-id="campaignId"
          :session-id="session.id"
        />
        <SessionRunBar
          v-if="full && full.status !== 'ARCHIVED' && !campaign?.readOnly"
          :campaign-id="campaignId"
          :session="full"
          always
          :quiet="invitable"
          @start="actions.starting.value = full"
          @end="closing = true"
        />
        <div
          v-if="closable && full?.state !== 'RUNNING'"
          class="flex flex-wrap items-center gap-3 rounded-control bg-parchment-sunk p-3"
        >
          <p class="flex-1">
            {{ t("sessions.dialog.closeHint") }}
          </p>
          <BaseButton
            :variant="startable ? 'secondary' : 'primary'"
            icon="ui-check-circle"
            @click="closing = true"
          >
            {{ t("sessions.actions.close") }}
          </BaseButton>
        </div>
        <div
          v-if="invitable"
          class="flex flex-wrap items-center gap-3 rounded-control bg-parchment-sunk p-3"
        >
          <p class="flex-1">
            {{ t("sessions.dialog.inviteHint") }}
          </p>
          <BaseButton
            variant="primary"
            icon="ui-mail"
            @click="actions.ask('invite', full!)"
          >
            {{ t("sessions.actions.invite") }}
          </BaseButton>
        </div>
        <SessionConfirmDialog :actions="actions" />
        <SessionStartDialog
          v-if="actions.starting.value"
          :campaign-id="campaignId"
          :session="actions.starting.value"
          @close="actions.starting.value = null"
        />
        <SessionCloseDialog
          v-if="closing && full"
          :campaign-id="campaignId"
          :session="full"
          @close="closing = false"
        />

        <div
          v-if="answerable"
          class="grid gap-2 rounded-control bg-parchment-sunk p-3"
        >
          <p class="font-heading font-bold text-heading">
            {{ session.ownResponse ? t("sessions.dialog.yourAnswer", { answer: t(`sessions.answer.${session.ownResponse}`) }) : t("sessions.dialog.askAnswer") }}
          </p>
          <SessionAnswerButtons
            :current="session.ownResponse"
            :busy="actions.busy.value"
            @answer="(response) => actions.answer(session!, response)"
          />
        </div>

        <section
          v-if="session.invitationMessage"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-message`"
        >
          <h3
            :id="`${sectionId}-message`"
            class="dialog-heading"
          >
            {{ t("sessions.dialog.message") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ session.invitationMessage }}
          </p>
        </section>

        <section
          v-if="session.announcementHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-announcement`"
        >
          <h3
            :id="`${sectionId}-announcement`"
            class="dialog-heading"
          >
            {{ t("sessions.dialog.announcement") }}
          </h3>
          <SafeHtml :html="session.announcementHtml" />
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-participants`"
        >
          <h3
            :id="`${sectionId}-participants`"
            class="dialog-heading flex flex-wrap items-baseline justify-between gap-2"
          >
            {{ t("sessions.dialog.participants") }}
            <span
              v-if="counts && session.state === 'INVITED'"
              class="num text-[0.875rem] font-normal text-ink-2"
            >{{ t("sessions.counts", counts) }}</span>
          </h3>
          <p
            v-if="!answers.length"
            class="text-ink-2"
          >
            {{ t("sessions.dialog.noParticipants") }}
          </p>
          <ul
            v-else
            class="flex flex-col divide-y divide-line"
          >
            <li
              v-for="entry in answers"
              :key="entry.userId"
              class="flex min-h-10 items-center gap-2.5"
            >
              <span class="flex-1">{{ names.nameOf(entry.userId) }}</span>
              <Badge
                v-if="session.state === 'INVITED'"
                :tone="ANSWER_LOOK[entry.response ?? 'OPEN'].tone"
                :icon="ANSWER_LOOK[entry.response ?? 'OPEN'].icon"
              >
                {{ t(`sessions.answer.${entry.response ?? "OPEN"}`) }}
              </Badge>
            </li>
          </ul>
        </section>

        <template v-if="full">
          <section
            v-if="startScene || prepared.length"
            class="grid gap-2"
            :aria-labelledby="`${sectionId}-preparation`"
          >
            <h3
              :id="`${sectionId}-preparation`"
              class="dialog-heading"
            >
              {{ t("sessions.dialog.preparation") }}
            </h3>
            <p
              v-if="startScene"
              class="flex items-center gap-1.5"
            >
              <Icon
                name="nav-storylines"
                :size="16"
                class="text-gold"
              />
              {{ t("sessions.dialog.startScene") }}
              <ReferenceName
                :name="startScene.name"
                :open="openerOf(startScene.assetId, startScene.assetType)"
              />
            </p>
            <ul
              v-if="prepared.length"
              class="grid gap-1"
            >
              <li
                v-for="entry in prepared"
                :key="entry.assetId"
                class="flex items-center gap-2"
              >
                <Icon
                  name="ui-check"
                  :size="16"
                  class="text-gold"
                />
                <ReferenceName
                  :name="entry.name"
                  :open="openerOf(entry.assetId, entry.assetType)"
                />
              </li>
            </ul>
          </section>
          <section
            class="grid gap-2"
            :aria-labelledby="`${sectionId}-agenda`"
          >
            <h3
              :id="`${sectionId}-agenda`"
              class="dialog-heading"
            >
              {{ t("sessions.dialog.agenda") }}
            </h3>
            <SafeHtml
              v-if="full.agendaHtml"
              :html="full.agendaHtml"
            />
            <p
              v-else
              class="text-ink-2"
            >
              {{ t("sessions.dialog.noAgenda") }}
            </p>
          </section>
        </template>

        <div>
          <BaseButton
            v-if="session.state !== 'PLAYED'"
            icon="ui-calendar"
            @click="actions.download(session)"
          >
            {{ t("sessions.actions.calendar") }}
          </BaseButton>
        </div>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads of the dialog: serif in the brand colour over a fine golden rule (like quests). */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>

<script setup lang="ts">
/**
 * "Vergangene Sessions" on the player view's overview: the played sessions, newest first, each with
 * its date and how long it ran. Opened (the newest from the start) it shows the recap, who came and
 * the session's chronicle as the reader sees it (players get the review only while the game master
 * shares it). Nothing shows before the first played session.
 */
import { toRefSegment } from "@dnd/contracts";
import { computed, ref, useId } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentMentions } from "@/core/content/contentMentions";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import SessionChronicle from "@/modules/chronicle/components/SessionChronicle.vue";

import { useSessionFormat } from "../format";
import { useParticipantNames } from "../participants";
import { sessionsQuery } from "../queries";

const props = defineProps<{ campaignId: string }>();

/** At most this many; the sessions page lists the rest. */
const SHOWN = 5;

const { t } = useAppI18n();
const { list } = useFormat();
const route = useRoute();
const id = useId();
const format = useSessionFormat();
const names = useParticipantNames(() => props.campaignId);
// Mentions in the recap show current names and open their content.
provideContentMentions(
  () => props.campaignId,
  () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })),
);
const sessions = useCampaignQuery(() => props.campaignId, (id) => sessionsQuery(id));

const played = computed(() =>
  (sessions.data.value ?? []).filter((session) => session.state === "PLAYED").sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
);
const shown = computed(() => played.value.slice(0, SHOWN));
/** The open one; until somebody chooses, the newest. */
const chosen = ref<string | null | undefined>(undefined);
const openId = computed(() => (chosen.value === undefined ? (shown.value[0]?.id ?? null) : chosen.value));
const toggle = (sessionId: string) => (chosen.value = openId.value === sessionId ? null : sessionId);

const player = computed(() => route.meta.area === "player");
const params = computed(() => ({ campaign: route.params.campaign as string }));
const listRoute = computed(() => ({ name: player.value ? "player-sessions" : "campaign-sessions", params: params.value }));
const viewRoute = (sessionId: string) => ({
  name: player.value ? "player-sessions-session" : "campaign-sessions-session",
  params: { ...params.value, session: toRefSegment(sessionId) },
});
</script>

<template>
  <SectionCard
    v-if="shown.length"
    :title="t('sessions.pastList.title')"
    :subtitle="t('sessions.pastList.count', played.length, { count: played.length })"
    icon="ui-hourglass"
  >
    <template #header-actions>
      <BaseButton
        variant="ghost"
        size="sm"
        :to="listRoute"
      >
        {{ t("sessions.next.all") }}
      </BaseButton>
    </template>
    <ul class="flex flex-col gap-2">
      <li
        v-for="session in shown"
        :key="session.id"
        class="overflow-hidden rounded-card border bg-parchment"
        :class="openId === session.id ? 'border-gold' : 'border-line'"
      >
        <button
          :id="`${id}-${session.id}`"
          type="button"
          class="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-parchment-sunk/60 focus-visible:outline-2 focus-visible:outline-gold"
          :aria-expanded="openId === session.id"
          :aria-controls="`${id}-${session.id}-panel`"
          @click="toggle(session.id)"
        >
          <span class="min-w-0 flex-1">
            <span class="block font-heading text-[1rem] font-bold text-heading">
              <span class="num text-brand">{{ format.label(session) }}</span> · {{ session.name }}
            </span>
            <span class="meta num mt-0.5 block">
              {{ format.when(session) }}<template v-if="session.played"> · {{ format.played(session.played) }}</template>
            </span>
          </span>
          <Icon
            :name="openId === session.id ? 'ui-chevron-up' : 'ui-chevron-down'"
            :size="16"
            class="shrink-0 text-ink-3"
          />
        </button>
        <div
          v-if="openId === session.id"
          :id="`${id}-${session.id}-panel`"
          role="region"
          :aria-labelledby="`${id}-${session.id}`"
          class="flex flex-col gap-3 border-t border-line px-3 py-3"
        >
          <SafeHtml
            v-if="session.played?.recapHtml"
            class="text-[0.9375rem]"
            :html="session.played.recapHtml"
          />
          <p
            v-if="session.played?.attendeeIds.length"
            class="meta"
          >
            {{ t("sessions.attended", { names: list(session.played.attendeeIds.map(names.nameOf)) }) }}
          </p>
          <SessionChronicle
            :campaign-id="campaignId"
            :session-id="session.id"
          />
          <BaseButton
            class="self-start"
            variant="ghost"
            size="sm"
            icon="aktion-ansehen"
            :to="viewRoute(session.id)"
          >
            {{ t("sessions.pastList.open") }}
          </BaseButton>
        </div>
      </li>
    </ul>
  </SectionCard>
</template>

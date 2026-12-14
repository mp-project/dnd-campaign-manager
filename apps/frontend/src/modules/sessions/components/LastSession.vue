<script setup lang="ts">
/**
 * "Zuletzt gespielt" on the player view's overview: the newest played session with how long it ran,
 * who came and its recap (players get the review only while the game master shares it). It opens the
 * session's dialog, where its chronicle stands. Nothing shows before the first played session.
 */
import { toRefSegment } from "@dnd/contracts";
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentMentions } from "@/core/content/contentMentions";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { useSessionFormat } from "../format";
import { useParticipantNames } from "../participants";
import { sessionsQuery } from "../queries";

const props = defineProps<{ campaignId: string }>();

const { t } = useAppI18n();
const { list } = useFormat();
const route = useRoute();
const format = useSessionFormat();
const names = useParticipantNames(() => props.campaignId);
// Mentions in the recap show current names and open their content.
provideContentMentions(
  () => props.campaignId,
  () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })),
);
const sessions = useCampaignQuery(() => props.campaignId, (id) => sessionsQuery(id));

const last = computed(
  () =>
    (sessions.data.value ?? [])
      .filter((session) => session.state === "PLAYED")
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0] ?? null,
);
const viewRoute = computed(() =>
  last.value
    ? {
        name: route.meta.area === "player" ? "player-sessions-session" : "campaign-sessions-session",
        params: { campaign: route.params.campaign as string, session: toRefSegment(last.value.id) },
      }
    : null,
);
</script>

<template>
  <SectionCard
    v-if="last && viewRoute"
    :title="t('sessions.last.title')"
    icon="ui-hourglass"
  >
    <div class="flex flex-col gap-1.5">
      <span class="eyebrow text-gold">{{ format.label(last) }}</span>
      <RouterLink
        :to="viewRoute"
        class="font-heading text-[1.125rem] font-bold text-heading hover:underline"
      >
        {{ last.name }}
      </RouterLink>
      <p class="meta num">
        {{ format.when(last) }}<template v-if="last.played">
          · {{ format.played(last.played) }}
        </template>
      </p>
      <SafeHtml
        v-if="last.played?.recapHtml"
        class="line-clamp-4 text-[0.9375rem]"
        :html="last.played.recapHtml"
      />
      <p
        v-if="last.played?.attendeeIds.length"
        class="meta"
      >
        {{ t("sessions.attended", { names: list(last.played.attendeeIds.map(names.nameOf)) }) }}
      </p>
      <BaseButton
        class="mt-1 self-start"
        variant="ghost"
        size="sm"
        icon="aktion-ansehen"
        :to="viewRoute"
      >
        {{ t("sessions.last.open") }}
      </BaseButton>
    </div>
  </SectionCard>
</template>

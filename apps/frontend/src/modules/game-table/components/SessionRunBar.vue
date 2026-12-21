<script setup lang="ts">
/**
 * Runs a session from where it is listed (its dialog, the sessions, the campaign's overview), for
 * those who may: before it "Session starten" once its evening has come (`always` any time while it is
 * still to be played), while it runs its clock, the current scene, who is there, the way to the game
 * table, pausing, ending and taking the start back. Starting and ending open dialogs of the place
 * around it (`start`, `end`), which outlive this bar.
 */
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import type { SessionListItem } from "@/modules/sessions/api";
import { dueUntil } from "@/modules/sessions/model";
import { useParticipantNames } from "@/modules/sessions/participants";

import { useGameTableActions, useSessionClock } from "../actions";
import { pauseGameTable } from "../api";
import { clockText, startsSoon } from "../model";
import { gameTableQuery } from "../queries";
import WithdrawStartDialog from "./WithdrawStartDialog.vue";

const props = defineProps<{
  campaignId: string;
  session: Pick<SessionListItem, "id" | "state" | "startsAt" | "endsAt">;
  always?: boolean;
  /** Something else is the main action beside it. */
  quiet?: boolean;
}>();
const emit = defineEmits<{ start: []; end: [] }>();

const { t } = useAppI18n();
const { list } = useFormat();
const { can } = useCan();
const { segment } = useCurrentCampaign();
const actions = useGameTableActions(() => props.campaignId);
const names = useParticipantNames(() => props.campaignId);

const allowed = computed(() => can("gameTable.run"));
const runs = computed(() => allowed.value && props.session.state === "RUNNING");
const startable = computed(
  () =>
    allowed.value &&
    (props.session.state === "DRAFT" || props.session.state === "INVITED") &&
    dueUntil(props.session) > Date.now() &&
    (props.always || startsSoon(props.session)),
);

const table = useCampaignQuery(() => props.campaignId, gameTableQuery, () => runs.value);
const running = computed(() => (table.data.value?.session?.id === props.session.id ? table.data.value.session : null));
const elapsed = useSessionClock(() => running.value);
const scene = computed(() => table.data.value?.visits.find((visit) => visit.id === table.data.value?.scene?.visitId)?.sectionName ?? null);
const tableRoute = computed(() => ({ name: "game-table", params: { campaign: segment.value ?? "" } }));
const withdrawing = ref(false);
</script>

<template>
  <section
    v-if="runs"
    class="grid gap-3 rounded-control border border-gold bg-parchment-sunk p-3"
    :aria-label="t('game-table.run.label')"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Badge
        :tone="running?.pausedAt ? 'neutral' : 'gold'"
        :icon="running?.pausedAt ? 'ui-pause' : 'ui-play'"
      >
        {{ running?.pausedAt ? t("game-table.run.paused") : t("game-table.run.live") }}
      </Badge>
      <span
        v-if="running"
        class="num font-heading text-[1.25rem] font-bold text-heading"
        :aria-label="t('game-table.run.clock')"
      >{{ clockText(elapsed) }}</span>
      <span
        v-if="running"
        class="flex min-w-0 items-center gap-1.5"
      >
        <Icon
          name="nav-storylines"
          :size="16"
          class="shrink-0 text-gold"
        />
        {{ scene ?? t("game-table.free.title") }}
      </span>
    </div>
    <p
      v-if="running?.presentUserIds.length"
      class="meta"
    >
      {{ t("game-table.run.present", { names: list(running.presentUserIds.map(names.nameOf)) }) }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        variant="primary"
        icon="nav-spielbrett"
        :to="tableRoute"
      >
        {{ t("game-table.run.open") }}
      </BaseButton>
      <BaseButton
        v-if="running"
        :icon="running.pausedAt ? 'ui-play' : 'ui-pause'"
        :loading="actions.busy.value"
        @click="actions.run((id) => pauseGameTable(id, !running?.pausedAt))"
      >
        {{ running.pausedAt ? t("game-table.run.resume") : t("game-table.run.pause") }}
      </BaseButton>
      <BaseButton
        icon="ui-flag"
        @click="emit('end')"
      >
        {{ t("game-table.run.end") }}
      </BaseButton>
      <BaseButton
        variant="ghost"
        icon="aktion-zurueck"
        @click="withdrawing = true"
      >
        {{ t("game-table.run.withdraw") }}
      </BaseButton>
    </div>
    <WithdrawStartDialog
      v-if="withdrawing"
      :campaign-id="campaignId"
      @close="withdrawing = false"
    />
  </section>
  <div
    v-else-if="startable"
    class="flex flex-wrap items-center gap-3 rounded-control bg-parchment-sunk p-3"
  >
    <p class="flex-1 basis-48">
      {{ t("game-table.run.startHint") }}
    </p>
    <BaseButton
      :variant="quiet ? 'secondary' : 'primary'"
      icon="ui-play"
      @click="emit('start')"
    >
      {{ t("game-table.run.start") }}
    </BaseButton>
  </div>
</template>

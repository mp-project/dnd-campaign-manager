<script setup lang="ts">
/**
 * The way the group took, the latest scene first, each with how it turned out; a scene opens with
 * its outcome and suggestions (`VisitDialog`). The last change of scene can be taken back here.
 */
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { storylinesQuery } from "@/modules/storylines/queries";

import { takeSceneBack } from "../api";
import VisitDialog from "../components/VisitDialog.vue";
import type { ChapterEmits, ChapterProps } from "./chapterProps";

const props = defineProps<ChapterProps>();
defineEmits<ChapterEmits>();

const { t } = useAppI18n();
const { date } = useFormat();
const storylines = useCampaignQuery(() => props.campaignId, (id) => storylinesQuery(id));
const currentId = computed(() => props.table.scene?.visitId ?? null);
const visits = computed(() =>
  [...props.table.visits].reverse().map((visit) => {
    const storyline = storylines.data.value?.find((entry) => entry.id === visit.storylineId);
    const section = storyline?.sections.find((entry) => entry.id === visit.sectionId);
    return {
      visit,
      storyline: storyline?.name ?? "",
      outcome: section?.outcomes.find((entry) => entry.key === visit.outcomeKey)?.label ?? null,
      open: visit.outcomeKey === null && !!section?.outcomes.length,
    };
  }),
);
const opened = ref<string | null>(null);
const openedVisit = computed(() => props.table.visits.find((visit) => visit.id === opened.value) ?? null);
</script>

<template>
  <div class="flow-block grid gap-5">
    <h1 class="chapter-title page-title">
      {{ t("game-table.chapters.story") }}
    </h1>
    <p
      v-if="!visits.length"
      class="text-ink-2"
    >
      {{ t("game-table.path.none") }}
    </p>
    <div v-if="currentId">
      <BaseButton
        size="md"
        icon="aktion-zurueck"
        :loading="actions.busy.value"
        @click="actions.run((id) => takeSceneBack(id, currentId))"
      >
        {{ t("game-table.path.takeBack") }}
      </BaseButton>
    </div>
    <ul class="grid gap-2">
      <li
        v-for="entry in visits"
        :key="entry.visit.id"
      >
        <button
          type="button"
          class="flex w-full items-start gap-3 rounded-control border bg-parchment-card p-3 text-left hover:border-gold"
          :class="entry.visit.id === currentId ? 'border-gold' : 'border-line'"
          data-track="game-table.path.open"
          @click="opened = entry.visit.id"
        >
          <Icon
            :name="entry.visit.id === currentId ? 'ui-play' : entry.open ? 'ui-minus' : 'ui-check'"
            :size="20"
            class="mt-0.5 shrink-0 text-gold"
          />
          <span class="grid min-w-0 flex-1 gap-0.5">
            <span class="font-semibold text-heading">{{ entry.visit.sectionName ?? t("common.reference.unknown") }}</span>
            <span class="meta">{{ [entry.storyline, date(entry.visit.enteredAt, "dateTime")].filter(Boolean).join(" · ") }}</span>
            <span
              v-if="entry.open && entry.visit.id !== currentId"
              class="meta"
            >{{ t("game-table.path.open") }}</span>
          </span>
          <Badge
            v-if="entry.outcome"
            tone="gold"
          >
            {{ entry.outcome }}
          </Badge>
          <Badge
            v-else-if="entry.visit.id === currentId"
            tone="blue"
          >
            {{ t("game-table.path.now") }}
          </Badge>
        </button>
      </li>
    </ul>
    <VisitDialog
      v-if="openedVisit"
      :campaign-id="campaignId"
      :visit="openedVisit"
      :characters="table.characters"
      @close="opened = null"
    />
  </div>
</template>

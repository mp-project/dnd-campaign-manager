<script setup lang="ts">
/**
 * The way the group took: the last scenes played in their order, the current one marked; earlier ones
 * open with their outcome (`VisitDialog`). The last change of scene can be taken back here.
 */
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { GameTableActions } from "../actions";
import { type GameTable, takeSceneBack } from "../api";
import VisitDialog from "./VisitDialog.vue";

const props = defineProps<{ campaignId: string; table: GameTable; actions: GameTableActions }>();

const { t } = useAppI18n();
const SHOWN = 6;
const all = ref(false);
const opened = ref<string | null>(null);
const shown = computed(() => (all.value ? props.table.visits : props.table.visits.slice(-SHOWN)));
const hidden = computed(() => props.table.visits.length - shown.value.length);
const currentId = computed(() => props.table.scene?.visitId ?? null);
const openedVisit = computed(() => props.table.visits.find((visit) => visit.id === opened.value) ?? null);
</script>

<template>
  <nav
    v-if="table.visits.length"
    class="flex flex-wrap items-center gap-1.5 text-[0.875rem]"
    :aria-label="t('game-table.path.label')"
  >
    <BaseButton
      v-if="hidden"
      variant="ghost"
      size="xs"
      @click="all = true"
    >
      {{ t("game-table.path.earlier", hidden, { count: hidden }) }}
    </BaseButton>
    <template
      v-for="(visit, index) in shown"
      :key="visit.id"
    >
      <Icon
        v-if="index > 0 || hidden"
        name="ui-chevron-right"
        :size="16"
        class="text-ink-3"
      />
      <span
        v-if="visit.id === currentId"
        class="rounded-full bg-primary px-3 py-1 font-semibold text-parchment-card"
        aria-current="step"
      >{{ visit.sectionName }}</span>
      <button
        v-else
        type="button"
        data-track="game-table.path.open"
        class="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-parchment-card px-3 hover:border-gold"
        :title="visit.outcomeKey ? undefined : t('game-table.path.open')"
        @click="opened = visit.id"
      >
        <Icon
          :name="visit.outcomeKey ? 'ui-check' : 'ui-minus'"
          :size="16"
          class="text-ink-3"
        />{{ visit.sectionName ?? t("common.reference.unknown") }}
      </button>
    </template>
    <BaseButton
      v-if="currentId"
      variant="ghost"
      size="sm"
      icon="aktion-zurueck"
      class="ml-auto"
      :loading="actions.busy.value"
      @click="actions.run((id) => takeSceneBack(id, currentId))"
    >
      {{ t("game-table.path.takeBack") }}
    </BaseButton>
    <VisitDialog
      v-if="openedVisit"
      :campaign-id="campaignId"
      :visit="openedVisit"
      :characters="table.characters"
      @close="opened = null"
    />
  </nav>
</template>

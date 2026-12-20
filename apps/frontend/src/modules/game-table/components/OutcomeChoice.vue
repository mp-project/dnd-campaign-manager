<script setup lang="ts">
/** How a scene turned out: one of its outcomes, a second tap takes it back. Also for scenes played earlier. */
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { GameTableActions } from "../actions";
import { type TableVisit, updateVisit } from "../api";

const props = defineProps<{
  actions: GameTableActions;
  visit: Pick<TableVisit, "id" | "outcomeKey">;
  outcomes: readonly { key: string; label: string }[];
}>();

const { t } = useAppI18n();
const choose = (key: string) =>
  void props.actions.run((id) => updateVisit(id, props.visit.id, { outcomeKey: props.visit.outcomeKey === key ? null : key }));
</script>

<template>
  <div class="grid gap-1.5">
    <div
      class="flex flex-wrap gap-2"
      role="group"
      :aria-label="t('game-table.outcome.title')"
    >
      <button
        v-for="outcome in outcomes"
        :key="outcome.key"
        type="button"
        data-track="game-table.outcome"
        class="inline-flex min-h-11 items-center gap-2 rounded-control border px-4 text-left font-semibold"
        :class="
          visit.outcomeKey === outcome.key
            ? 'border-primary bg-primary text-parchment-card'
            : 'border-gold bg-parchment-card text-heading hover:bg-parchment-sunk'
        "
        :aria-pressed="visit.outcomeKey === outcome.key"
        :disabled="actions.busy.value"
        @click="choose(outcome.key)"
      >
        <Icon
          :name="visit.outcomeKey === outcome.key ? 'ui-check' : 'ui-hand'"
          :size="16"
        />{{ outcome.label }}
      </button>
    </div>
    <p class="meta">
      {{ visit.outcomeKey ? t("game-table.outcome.takeBack") : t("game-table.outcome.hint") }}
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * The table without a scene: the group does what it likes. Offers the scene the session was to begin
 * with, the one played last (it goes on where it was left) and any other.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import type { FullSession } from "@/modules/sessions/api";
import { storylinesQuery } from "@/modules/storylines/queries";

import type { GameTableActions } from "../actions";
import { changeScene, type GameTable, takeSceneBack } from "../api";

const props = defineProps<{ campaignId: string; table: GameTable; session: FullSession | null; actions: GameTableActions }>();
const emit = defineEmits<{ pick: [] }>();

const { t } = useAppI18n();
const storylines = useCampaignQuery(() => props.campaignId, (id) => storylinesQuery(id));
const sections = computed(() => (storylines.data.value ?? []).flatMap((storyline) => storyline.sections).filter((section) => section.status !== "ARCHIVED"));

const last = computed(() => {
  const visit = props.table.visits.at(-1);
  return sections.value.find((section) => section.id === visit?.sectionId) ?? null;
});
/** The planned first scene, as long as nobody played it in this session. */
const first = computed(() => {
  const assetId = props.session?.startSectionAssetId;
  const played = props.table.visits.some((visit) => visit.sessionId === props.session?.id && visit.sectionAssetId === assetId);
  return assetId && !played ? (sections.value.find((section) => section.assetId === assetId) ?? null) : null;
});
const go = (sectionId: string) => void props.actions.run((id) => changeScene(id, { sectionId, expectedVisitId: null }));
const resume = () => void props.actions.run((id) => takeSceneBack(id, null));
</script>

<template>
  <section
    class="grid justify-items-start gap-4"
    aria-labelledby="table-free"
  >
    <div class="flex items-center gap-3">
      <Icon
        name="ui-compass"
        :size="40"
        class="shrink-0 text-brand"
      />
      <h1
        id="table-free"
        class="page-title"
      >
        {{ t("game-table.free.title") }}
      </h1>
    </div>
    <p class="text-ink-2">
      {{ t("game-table.free.text") }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        v-if="first"
        variant="primary"
        icon="ui-play"
        :disabled="actions.busy.value"
        @click="go(first.id)"
      >
        {{ t("game-table.free.begin", { name: first.name }) }}
      </BaseButton>
      <BaseButton
        v-if="last && last.id !== first?.id"
        :variant="first ? 'secondary' : 'primary'"
        icon="aktion-zurueck"
        :disabled="actions.busy.value"
        @click="resume"
      >
        {{ t("game-table.free.resume", { name: last.name }) }}
      </BaseButton>
      <BaseButton
        :variant="first || last ? 'secondary' : 'primary'"
        icon="nav-storylines"
        @click="emit('pick')"
      >
        {{ t("game-table.free.pick") }}
      </BaseButton>
    </div>
  </section>
</template>

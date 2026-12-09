<script setup lang="ts">
/**
 * The quests a person or faction gives or takes back, or that play at a place, as a section of that
 * content's view (dialog, peeks, pinned windows): each quest the viewer reads, opening its own view,
 * with what the content has to do with it and the quest's state. Nothing is shown while there is none.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";

import type { QuestListItem } from "../api";
import { QUEST_STATE_LOOK, QUEST_STATES } from "../model";
import { involvedQuestsQuery } from "../queries";

const props = defineProps<{ campaignId: string; assetId: string }>();

const { t } = useAppI18n();
const headingId = useId();
const opener = useContentOpener();

const quests = useQuery(computed(() => involvedQuestsQuery(props.campaignId, props.assetId)));

type Part = "giver" | "handIn" | "location";
/** What the content has to do with a quest (the list only holds quests it is named in). */
function partsOf(quest: QuestListItem): Part[] {
  const parts: Part[] = [];
  if (quest.giverAssetId === props.assetId) parts.push("giver");
  if (quest.handInAssetId === props.assetId) parts.push("handIn");
  if (quest.locationAssetId === props.assetId) parts.push("location");
  return parts;
}

/** Running quests first (offered, accepted), then planned, then finished; by name within. */
const rows = computed(() => {
  const order = (quest: QuestListItem) => {
    const index = ["OFFERED", "ACCEPTED", "PLANNED", "COMPLETED", "FAILED"].indexOf(quest.state);
    return index < 0 ? QUEST_STATES.length : index;
  };
  return [...(quests.data.value ?? [])]
    .sort((left, right) => order(left) - order(right) || left.name.localeCompare(right.name))
    .map((quest) => ({ quest, parts: partsOf(quest) }));
});

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "QUEST" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
</script>

<template>
  <section
    v-if="rows.length"
    class="grid gap-2"
    :aria-labelledby="headingId"
  >
    <h3
      :id="headingId"
      class="involved-heading"
    >
      {{ t("quests.involved.title") }}
    </h3>
    <ul class="grid gap-2">
      <li
        v-for="{ quest, parts } in rows"
        :key="quest.id"
        class="card-sunk flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
      >
        <span class="min-w-0">
          <ReferenceName
            :name="quest.name"
            :open="openerOf(quest.assetId)"
          />
          <span
            v-if="parts.length"
            class="block text-[0.875rem] text-ink-2"
          >
            <!-- i18n-dynamic: quests.involved.parts.* -->
            {{ parts.map((part) => t(`quests.involved.parts.${part}`)).join(" · ") }}
          </span>
        </span>
        <Badge
          :tone="QUEST_STATE_LOOK[quest.state].tone"
          :icon="QUEST_STATE_LOOK[quest.state].icon"
        >
          <!-- i18n-dynamic: quests.states.* -->
          {{ t(`quests.states.${quest.state}`) }}
        </Badge>
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* Like the section heads of the content dialogs it sits in. */
.involved-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>

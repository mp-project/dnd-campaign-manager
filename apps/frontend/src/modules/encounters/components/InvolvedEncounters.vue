<script setup lang="ts">
/**
 * The encounters at a place or with a person or monster, as a section of that content's view
 * (dialog, peeks, pinned windows): each encounter the viewer reads, opening its own view, with what
 * the content has to do with it (for persons their side, full view) and where it stands. Players
 * never get encounters by monster. Nothing is shown while there is none.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";

import type { EncounterListItem } from "../api";
import { useEncounterFormat } from "../format";
import { stateLookOf } from "../model";
import { involvedEncountersQuery } from "../queries";

const props = defineProps<{ campaignId: string; assetId: string }>();

// i18n-dynamic: encounters.involved.parts.*, encounters.sides.*
const { t } = useAppI18n();
const headingId = useId();
const opener = useContentOpener();
const encounterFormat = useEncounterFormat();

const encounters = useQuery(computed(() => involvedEncountersQuery(props.campaignId, props.assetId)));

/** What the content has to do with an encounter (the list only holds encounters it is named in). */
function partsOf(encounter: EncounterListItem): string[] {
  const parts: string[] = [];
  if (encounter.locationAssetId === props.assetId) parts.push(t("encounters.involved.parts.location"));
  if (encounter.view === "FULL") {
    const monster = encounter.monsters.find((entry) => entry.monsterAssetId === props.assetId);
    if (monster) parts.push(t("encounters.involved.parts.monster", { count: monster.count }));
    const npc = encounter.npcs.find((entry) => entry.npcAssetId === props.assetId);
    if (npc) parts.push(t("encounters.involved.parts.npc", { side: t(`encounters.sides.${npc.side}`) }));
  } else if (encounter.npcAssetIds.includes(props.assetId)) {
    parts.push(t("encounters.involved.parts.present"));
  }
  return parts;
}

/** Running encounters first, then planned, then finished and discarded; by name within. */
const rows = computed(() => {
  const order = ["ACTIVE", "PLANNED", "COMPLETED", "DISCARDED"];
  return [...(encounters.data.value ?? [])]
    .sort((left, right) => order.indexOf(left.state) - order.indexOf(right.state) || left.name.localeCompare(right.name))
    .map((encounter) => ({ encounter, parts: partsOf(encounter) }));
});

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "ENCOUNTER" };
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
      {{ t("encounters.involved.title") }}
    </h3>
    <ul class="grid gap-2">
      <li
        v-for="{ encounter, parts } in rows"
        :key="encounter.id"
        class="card-sunk flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
      >
        <span class="min-w-0">
          <ReferenceName
            :name="encounter.name"
            :open="openerOf(encounter.assetId)"
          />
          <span
            v-if="parts.length"
            class="block text-[0.875rem] text-ink-2"
          >
            {{ parts.join(" · ") }}
          </span>
        </span>
        <Badge
          :tone="stateLookOf(encounter).tone"
          :icon="stateLookOf(encounter).icon"
        >
          {{ encounterFormat.state(encounter) }}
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

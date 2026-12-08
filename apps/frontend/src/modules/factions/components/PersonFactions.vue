<script setup lang="ts">
/**
 * The factions a person belongs to, as a section of the person's view (its dialog, peeks and pinned
 * windows): each faction the viewer reads, opening its own view, leaders marked. Nothing is shown
 * while the person belongs to none (or to none the viewer reads).
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";

import { factionsOfPersonQuery } from "../queries";

const props = defineProps<{ campaignId: string; personAssetId: string }>();

const { t } = useAppI18n();
const headingId = useId();
const opener = useContentOpener();

const factions = useQuery(computed(() => factionsOfPersonQuery(props.campaignId, props.personAssetId)));
/** Where the person leads first, then by name. */
const rows = computed(() =>
  [...(factions.data.value ?? [])].sort(
    (left, right) =>
      Number(right.membership?.role === "LEADER") - Number(left.membership?.role === "LEADER") || left.name.localeCompare(right.name),
  ),
);

const openerOf = (assetId: string) => {
  const asset = { id: assetId, assetType: "FACTION" };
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
      class="dialog-heading"
    >
      {{ t("factions.personFactions.title") }}
    </h3>
    <ul class="grid gap-2 @md:grid-cols-2">
      <li
        v-for="faction in rows"
        :key="faction.id"
        class="card-sunk flex items-center justify-between gap-2 px-3 py-2"
      >
        <ReferenceName
          :name="faction.name"
          :open="openerOf(faction.assetId)"
        />
        <Badge
          v-if="faction.membership?.role === 'LEADER'"
          tone="gold"
        >
          {{ t("factions.memberRoles.LEADER") }}
        </Badge>
      </li>
    </ul>
  </section>
</template>

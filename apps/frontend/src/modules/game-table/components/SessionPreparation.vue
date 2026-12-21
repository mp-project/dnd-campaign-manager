<script setup lang="ts">
/** What the game master prepared for this evening, at hand beside the scene: the agenda and the prepared content. */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import type { FullSession } from "@/modules/sessions/api";

const props = defineProps<{ session: FullSession }>();

const { t } = useAppI18n();
const opener = useContentOpener();
const prepared = computed(() =>
  props.session.preparedAssetIds.flatMap((id) => props.session.references.find((reference) => reference.assetId === id) ?? []),
);
const assetOf = (entry: { assetId: string; assetType: string }) => ({ id: entry.assetId, assetType: entry.assetType });
</script>

<template>
  <section
    v-if="session.agendaHtml"
    class="grid gap-2"
    aria-labelledby="table-agenda"
  >
    <h2
      id="table-agenda"
      class="label"
    >
      {{ t("game-table.preparation.agenda") }}
    </h2>
    <SafeHtml
      class="rounded-control border border-line bg-parchment-card p-3"
      :html="session.agendaHtml"
    />
  </section>
  <section
    v-if="prepared.length"
    class="grid gap-2"
    aria-labelledby="table-prepared"
    data-book-break
  >
    <h2
      id="table-prepared"
      class="label"
    >
      {{ t("game-table.preparation.content") }}
    </h2>
    <ul class="flex flex-wrap gap-2">
      <li
        v-for="entry in prepared"
        :key="entry.assetId"
      >
        <BaseButton
          size="sm"
          :icon="opener.kindOf(entry)?.icon ?? 'ui-link'"
          :disabled="!opener.canOpen(assetOf(entry))"
          @click="opener.open(assetOf(entry))"
        >
          {{ entry.name }}
        </BaseButton>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
/** The group: who is where, and the places somebody of it has been to, the last one first. */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import GroupWhereabouts from "../components/GroupWhereabouts.vue";
import type { ChapterEmits, ChapterProps } from "./chapterProps";

const props = defineProps<ChapterProps>();
const emit = defineEmits<ChapterEmits>();

const { t } = useAppI18n();
const { list, relative } = useFormat();
const opener = useContentOpener();
const names = computed(() => new Map(props.table.characters.map((character) => [character.assetId, character.name])));
const places = computed(() =>
  props.table.places.map((place) => {
    const asset = { id: place.assetId, assetType: "LOCATION" };
    const visitors = place.visitedBy.flatMap((id) => names.value.get(id) ?? []);
    return { ...place, visitors: list(visitors), open: opener.canOpen(asset) ? () => opener.open(asset) : null };
  }),
);
</script>

<template>
  <div class="flow-block grid gap-6">
    <h1 class="chapter-title page-title">
      {{ t("game-table.chapters.group") }}
    </h1>
    <GroupWhereabouts
      :campaign-id="campaignId"
      :table="table"
      @enter="emit('enter', null)"
    />
    <section
      class="grid gap-2"
      aria-labelledby="table-places"
      data-book-break
    >
      <h2
        id="table-places"
        class="section-title"
      >
        {{ t("game-table.group.places") }}
      </h2>
      <p
        v-if="!places.length"
        class="text-ink-2"
      >
        {{ t("game-table.group.noPlaces") }}
      </p>
      <ul
        v-else
        class="grid gap-2"
      >
        <li
          v-for="place in places"
          :key="place.assetId"
          class="flex gap-2.5 rounded-control border border-line bg-parchment-card p-3"
        >
          <Icon
            name="nav-orte"
            :size="20"
            class="mt-0.5 shrink-0 text-earth"
          />
          <div class="min-w-0">
            <p class="font-semibold">
              <ReferenceName
                :name="place.name"
                :open="place.open"
              />
            </p>
            <p class="meta">
              {{ [relative(place.lastVisitedAt), place.visitors].filter(Boolean).join(" · ") }}
            </p>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

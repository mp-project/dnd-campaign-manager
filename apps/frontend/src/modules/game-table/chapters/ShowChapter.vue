<script setup lang="ts">
/**
 * Everything at hand to show the players: the scene and what it names, what is linked to them, what
 * was prepared for the session, and content searched for here (kept per campaign while the page is
 * open). Each with its pictures and the ways to show it: only the picture, or with its text.
 */
import { useQueries, useQuery } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import TextInput from "@/components/base/TextInput.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import { useContentOpener } from "@/core/content/contentOpener";
import { useReferenceSearch } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { usagesQuery } from "@/modules/asset-links/queries";
import { assetPicturesQuery } from "@/modules/media/queries";
import { storylineSectionQuery } from "@/modules/storylines/queries";

import ShowableRow, { type Showable } from "../components/ShowableRow.vue";
import { useTableReferences } from "../references";
import { useSearchedShowables } from "../showSearched";
import type { ChapterEmits, ChapterProps } from "./chapterProps";

const props = defineProps<ChapterProps>();
defineEmits<ChapterEmits>();

const NOT_SHOWN = new Set(["STORYLINE", "STORYLINE_SECTION", "PLAYLIST", "SOUND", "SESSION", "NOTE"]);
const SEARCH_TYPES = [
  "NPC",
  "LOCATION",
  "FACTION",
  "MONSTER",
  "QUEST",
  "ENCOUNTER",
  "PLAYER_CHARACTER",
  "ITEM",
  "SPELL",
  "FEAT",
  "FEATURE",
  "CLASS",
  "SUBCLASS",
  "SPECIES",
  "BACKGROUND",
] as const;

const { t } = useAppI18n();
const opener = useContentOpener();
const references = useTableReferences(() => props.campaignId, () => props.table, () => props.session);
const scene = useQuery(
  computed(() => ({
    ...storylineSectionQuery(props.campaignId, props.table.scene?.storylineId ?? "", props.table.scene?.sectionId ?? ""),
    enabled: !!props.table.scene,
  })),
);

function showable(entry: { assetId: string; assetType: string; name: string }): Showable {
  const asset = { id: entry.assetId, assetType: entry.assetType };
  const kind = opener.kindOf(asset);
  return {
    ...entry,
    icon: kind?.icon ?? "ui-link",
    kind: kind ? t(kind.label) : "",
    open: opener.canOpen(asset) ? () => opener.open(asset) : null,
  };
}

const sceneEntries = computed<Showable[]>(() => [
  ...(props.table.scene && scene.data.value
    ? [showable({ assetId: scene.data.value.assetId, assetType: "STORYLINE_SECTION", name: scene.data.value.name })]
    : []),
  ...references.value.filter((entry) => entry.inScene).map(showable),
]);
const prepared = computed(() => references.value.filter((entry) => !entry.inScene).map(showable));

const usages = useQueries({
  queries: computed(() => sceneEntries.value.map((entry) => usagesQuery(props.campaignId, entry.assetId))),
});
const linked = computed<Showable[]>(() => {
  const listed = new Set([...sceneEntries.value, ...prepared.value].map((entry) => entry.assetId));
  return usages.value.flatMap((usage) =>
    [...(usage.data?.outgoing ?? []), ...(usage.data?.incoming ?? [])].flatMap((link) => {
      if (!link.assetId || !link.assetType || NOT_SHOWN.has(link.assetType) || listed.has(link.assetId)) return [];
      listed.add(link.assetId);
      return [showable({ assetId: link.assetId, assetType: link.assetType, name: link.label ?? "" })];
    }),
  );
});

const searched = useSearchedShowables(props.campaignId);
const searching = ref(false);
const search = useReferenceSearch(() => props.campaignId, SEARCH_TYPES, () => searching.value);
watch(search.term, (term) => (searching.value = term.trim().length >= 2), { immediate: true });
const hits = computed(() => (searching.value ? search.hits.value.slice(0, 6) : []));
const found = computed<Showable[]>(() => searched.value.map(showable));
/** Takes a hit onto the list (first) and empties the search. */
function take(hit: { id: string; assetType: string; name: string }): void {
  searched.value = [{ assetId: hit.id, assetType: hit.assetType, name: hit.name }, ...searched.value.filter((other) => other.assetId !== hit.id)];
  search.term.value = "";
}
function forget(id: string): void {
  searched.value = searched.value.filter((other) => other.assetId !== id);
}

const parts = computed(() =>
  [
    { id: "found", label: t("game-table.pictures.found"), entries: found.value, removable: true },
    { id: "scene", label: t("game-table.pictures.scene"), entries: sceneEntries.value, removable: false },
    { id: "linked", label: t("game-table.pictures.linked"), entries: linked.value, removable: false },
    { id: "prepared", label: t("game-table.pictures.prepared"), entries: prepared.value, removable: false },
  ].filter((part) => part.entries.length),
);
const pictures = useQuery(
  computed(() => assetPicturesQuery(props.campaignId, parts.value.flatMap((part) => part.entries.map((entry) => entry.assetId)).slice(0, 100))),
);
const picturesOf = (assetId: string) => (pictures.data.value ?? []).filter((picture) => picture.assetId === assetId);
</script>

<template>
  <div class="flow-block grid gap-5">
    <div class="flow-block grid gap-2">
      <h1 class="chapter-title page-title">
        {{ t("game-table.chapters.pictures") }}
      </h1>
      <p class="meta">
        {{ t("game-table.pictures.hint") }}
      </p>
    </div>
    <div class="flow-block grid gap-2">
      <FormField
        v-slot="{ id, describedby }"
        :label="t('game-table.pictures.search')"
      >
        <TextInput
          :id="id"
          v-model="search.term.value"
          icon="aktion-suchen"
          :placeholder="t('game-table.pictures.searchPlaceholder')"
          :aria-describedby="describedby"
          data-track="game-table.show.search"
        />
      </FormField>
      <ul
        v-if="hits.length"
        class="grid gap-0.5 rounded-control border border-line p-1"
        :aria-label="t('game-table.pictures.hits')"
      >
        <li
          v-for="hit in hits"
          :key="hit.id"
        >
          <BaseButton
            variant="ghost"
            size="sm"
            :icon="opener.kindOf(hit)?.icon ?? 'ui-link'"
            class="w-full justify-start!"
            data-track="game-table.show.take"
            @click="take(hit)"
          >
            {{ hit.name }} <span
              v-if="opener.kindOf(hit)"
              class="meta ml-1"
            >{{ t(opener.kindOf(hit)!.label) }}</span>
          </BaseButton>
        </li>
      </ul>
    </div>
    <EmptyState
      v-if="!parts.length"
      icon="ui-image"
      :text="t('game-table.pictures.none')"
      compact
    />
    <section
      v-for="(part, index) in parts"
      :key="part.id"
      class="grid gap-2"
      :data-book-break="index > 0 || undefined"
      :aria-label="part.label"
    >
      <h2 class="label">
        {{ part.label }}
      </h2>
      <ul class="grid gap-3">
        <ShowableRow
          v-for="entry in part.entries"
          :key="entry.assetId"
          :campaign-id="campaignId"
          :entry="entry"
          :pictures="picturesOf(entry.assetId)"
          :removable="part.removable"
          @remove="forget(entry.assetId)"
        />
      </ul>
    </section>
  </div>
</template>

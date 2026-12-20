<script setup lang="ts">
/**
 * "Ort betreten": first the place (the scene's, those around where the group is, those visited, or
 * any by name), then who goes there (all at the table come chosen). Leaving some behind splits the
 * group; every place entered is remembered as visited.
 */
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import Icon from "@/components/base/Icon.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { foldText } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import { locationsQuery } from "@/modules/locations/queries";
import { storylineQuery } from "@/modules/storylines/queries";

import { useGameTableActions } from "../actions";
import { type GameTable, moveCharacters } from "../api";
import { charactersAtTable } from "../model";

const props = defineProps<{
  campaignId: string;
  table: Pick<GameTable, "characters" | "places" | "scene">;
  /** The place to enter, when it is known already. */
  placeAssetId?: string | null;
}>();
const emit = defineEmits<{ close: [] }>();

// i18n-dynamic: locations.types.*
const { t } = useAppI18n();
const { list } = useFormat();
const toast = useToast();
const actions = useGameTableActions(() => props.campaignId);
const locations = useCampaignQuery(() => props.campaignId, (id) => locationsQuery(id));

const storyline = useCampaignQuery(
  () => props.campaignId,
  (id) => storylineQuery(id, props.table.scene?.storylineId ?? ""),
  () => props.table.scene !== null,
);
const scenePlaceId = computed(
  () => storyline.data.value?.sections.find((section) => section.id === props.table.scene?.sectionId)?.locationAssetId ?? null,
);

const placeId = ref<string | null>(props.placeAssetId ?? null);
const term = ref<string | number | null>("");
const chosen = ref<string[]>(charactersAtTable(props.table.characters).map((character) => character.assetId));

const HITS = 20;
const all = computed(() => (locations.data.value ?? []).filter((place) => place.view !== "FULL" || place.status !== "ARCHIVED"));
const byAsset = computed(() => new Map(all.value.map((place) => [place.assetId, place])));
const byId = computed(() => new Map(all.value.map((place) => [place.id, place])));
const place = computed(() => (placeId.value ? (byAsset.value.get(placeId.value) ?? null) : null));
const visited = computed(() => new Set(props.table.places.map((entry) => entry.assetId)));

const hits = computed(() => {
  const needle = foldText(String(term.value ?? "").trim());
  return needle ? all.value.filter((entry) => foldText(entry.name).includes(needle)).slice(0, HITS) : [];
});
/**
 * Suggested places, each once: the scene's, then around the group (where a part of it is, inside,
 * beside and above that), then visited ones; not where everybody is already.
 */
const suggestions = computed(() => {
  const here = new Set(props.table.characters.flatMap((character) => character.locationAssetId ?? []));
  const standing = [...here].flatMap((id) => byAsset.value.get(id) ?? []);
  const inside = new Set(standing.map((entry) => entry.id));
  const above = new Set(standing.flatMap((entry) => entry.parentId ?? []));
  const groups = [
    { key: "scene", title: t("game-table.place.ofScene"), places: all.value.filter((entry) => entry.assetId === scenePlaceId.value) },
    {
      key: "near",
      title: t("game-table.place.near"),
      places: [...standing, ...all.value].filter((entry) => inside.has(entry.id) || above.has(entry.id) || (entry.parentId !== null && (inside.has(entry.parentId) || above.has(entry.parentId)))),
    },
    { key: "visited", title: t("game-table.place.visitedBefore"), places: props.table.places.flatMap((entry) => byAsset.value.get(entry.assetId) ?? []) },
    ...(standing.length ? [] : [{ key: "all", title: t("game-table.place.all"), places: all.value }]),
  ];
  const together = here.size === 1 && props.table.characters.every((character) => character.locationAssetId !== null);
  const seen = new Set<string>(together ? here : []);
  return groups
    .map((group) => ({
      ...group,
      places: group.places
        .filter((entry) => {
          if (seen.has(entry.assetId)) return false;
          seen.add(entry.assetId);
          return true;
        })
        .slice(0, 8),
    }))
    .filter((group) => group.places.length);
});
const shownGroups = computed(() =>
  String(term.value ?? "").trim() ? [{ key: "hits", title: t("game-table.place.hits"), places: hits.value }] : suggestions.value,
);
const parentName = (entry: { parentId: string | null }) => (entry.parentId ? byId.value.get(entry.parentId)?.name : undefined);
const behind = computed(() => charactersAtTable(props.table.characters).filter((character) => !chosen.value.includes(character.assetId)).length);

function toggle(assetId: string, goes: boolean): void {
  const rest = chosen.value.filter((id) => id !== assetId);
  chosen.value = goes ? [...rest, assetId] : rest;
}
async function enter(): Promise<void> {
  const target = place.value;
  if (!target || !chosen.value.length) return;
  if (!(await actions.run((id) => moveCharacters(id, chosen.value, target.assetId)))) return;
  const names = props.table.characters.filter((character) => chosen.value.includes(character.assetId)).map((character) => character.name);
  toast.show(t("game-table.place.entered", { name: target.name, names: list(names) }));
  emit("close");
}
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="place ? t('game-table.place.titleOf', { name: place.name }) : t('game-table.place.title')"
    width="640px"
    :busy="actions.busy.value"
    @update:model-value="emit('close')"
  >
    <div
      v-if="!place"
      class="grid gap-4"
    >
      <TextInput
        v-model="term"
        icon="aktion-suchen"
        :placeholder="t('game-table.place.search')"
        :aria-label="t('game-table.place.search')"
      />
      <section
        v-for="group in shownGroups"
        :key="group.key"
        class="grid gap-1.5"
      >
        <h3 class="label">
          {{ group.title }}
        </h3>
        <p
          v-if="!group.places.length"
          class="text-ink-2"
        >
          {{ t("game-table.place.noHits") }}
        </p>
        <ul class="grid gap-1.5 md:grid-cols-2">
          <li
            v-for="entry in group.places"
            :key="entry.assetId"
          >
            <button
              type="button"
              data-track="game-table.place.pick"
              class="flex min-h-11 w-full items-center gap-2.5 rounded-control border border-line bg-parchment-card px-3 py-2 text-left hover:border-gold"
              @click="placeId = entry.assetId"
            >
              <Icon
                name="nav-orte"
                :size="20"
                class="shrink-0 text-gold"
              />
              <span class="min-w-0">
                <span class="block truncate font-semibold text-heading">{{ entry.name }}</span>
                <span class="meta block truncate">{{ [t(`locations.types.${entry.type}`), parentName(entry)].filter(Boolean).join(" · ") }}</span>
              </span>
            </button>
          </li>
        </ul>
      </section>
      <p
        v-if="!shownGroups.length && !locations.isPending.value"
        class="text-ink-2"
      >
        {{ t("game-table.place.none") }}
      </p>
    </div>
    <div
      v-else
      class="grid gap-4"
    >
      <p class="flex flex-wrap items-center gap-2">
        <Badge
          :tone="visited.has(place.assetId) ? 'ok' : 'gold'"
          :icon="visited.has(place.assetId) ? 'ui-check' : 'ui-sparkle'"
        >
          {{ visited.has(place.assetId) ? t("game-table.place.visited") : t("game-table.place.firstTime") }}
        </Badge>
        <span
          v-if="parentName(place)"
          class="text-ink-2"
        >{{ parentName(place) }}</span>
        <BaseButton
          v-if="!placeAssetId"
          size="sm"
          variant="ghost"
          class="ml-auto"
          @click="placeId = null"
        >
          {{ t("game-table.place.other") }}
        </BaseButton>
      </p>
      <fieldset class="grid gap-1">
        <legend class="label">
          {{ t("game-table.place.who") }}
        </legend>
        <p
          v-if="!table.characters.length"
          class="text-ink-2"
        >
          {{ t("game-table.group.empty") }}
        </p>
        <CheckBox
          v-for="character in table.characters"
          :key="character.assetId"
          :model-value="chosen.includes(character.assetId)"
          :label="character.name"
          :description="character.locationAssetId === place.assetId ? t('game-table.place.alreadyHere') : byAsset.get(character.locationAssetId ?? '')?.name"
          @update:model-value="(goes: boolean) => toggle(character.assetId, goes)"
        />
      </fieldset>
      <p
        v-if="chosen.length && behind"
        class="meta flex items-center gap-1.5"
      >
        <Icon
          name="ui-users"
          :size="16"
        />{{ t("game-table.place.split", behind, { count: behind }) }}
      </p>
    </div>
    <template #footer>
      <BaseButton
        :disabled="actions.busy.value"
        @click="emit('close')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        v-if="place"
        variant="primary"
        icon="nav-orte"
        :disabled="!chosen.length"
        :loading="actions.busy.value"
        @click="enter"
      >
        {{ t("game-table.place.enter") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

<script setup lang="ts">
/** Where the group is: its characters by place, those not at the table faded, the place opening; "Ort betreten" moves them. */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import CharacterPortrait from "@/modules/characters/components/CharacterPortrait.vue";
import { useCharacterPortraits } from "@/modules/characters/portraits";
import { locationsQuery } from "@/modules/locations/queries";

import type { GameTable } from "../api";
import { charactersAtTable, groupByPlace } from "../model";

const props = defineProps<{ campaignId: string; table: Pick<GameTable, "characters" | "places"> }>();
const emit = defineEmits<{ enter: [] }>();

const { t } = useAppI18n();
const opener = useContentOpener();
const locations = useCampaignQuery(() => props.campaignId, (id) => locationsQuery(id));
const portraitOf = useCharacterPortraits(
  computed(() => props.campaignId),
  computed(() => props.table.characters.map((character) => character.assetId)),
);
const parts = computed(() => groupByPlace(props.table.characters));
const atTable = computed(() => new Set(charactersAtTable(props.table.characters).map((character) => character.assetId)));
const placeName = (assetId: string) =>
  locations.data.value?.find((place) => place.assetId === assetId)?.name ??
  props.table.places.find((place) => place.assetId === assetId)?.name ??
  t("common.reference.unknown");

const openerOf = (asset: { id: string; assetType: string }) => (opener.canOpen(asset) ? () => opener.open(asset) : null);
</script>

<template>
  <section
    class="grid gap-2"
    aria-labelledby="table-group"
  >
    <h2
      id="table-group"
      class="label"
    >
      {{ t("game-table.group.title") }}
    </h2>
    <p
      v-if="!table.characters.length"
      class="text-ink-2"
    >
      {{ t("game-table.group.empty") }}
    </p>
    <div
      v-for="part in parts"
      :key="part.locationAssetId ?? '-'"
      class="grid gap-1.5 rounded-control border border-line bg-parchment-card p-3"
    >
      <p class="flex items-center gap-1.5 font-semibold text-heading">
        <Icon
          name="ui-pin"
          :size="16"
          class="shrink-0 text-brand"
        />
        <ReferenceName
          v-if="part.locationAssetId"
          :name="placeName(part.locationAssetId)"
          :open="openerOf({ id: part.locationAssetId, assetType: 'LOCATION' })"
        />
        <span v-else>{{ t("game-table.group.nowhere") }}</span>
      </p>
      <ul class="grid gap-1.5">
        <li
          v-for="character in part.members"
          :key="character.assetId"
          class="flex items-center gap-2.5"
        >
          <CharacterPortrait
            :campaign-id="campaignId"
            :name="character.name"
            :cover="portraitOf(character.assetId)"
            :size="32"
            :class="!atTable.has(character.assetId) && 'opacity-60'"
          />
          <span class="min-w-0">
            <ReferenceName
              :name="character.name"
              :open="openerOf({ id: character.assetId, assetType: 'PLAYER_CHARACTER' })"
            />
            <span
              v-if="!atTable.has(character.assetId)"
              class="meta block"
            >{{ t("game-table.group.absent") }}</span>
          </span>
        </li>
      </ul>
    </div>
    <BaseButton
      v-if="table.characters.length"
      size="md"
      icon="nav-orte"
      class="justify-self-start"
      @click="emit('enter')"
    >
      {{ t("game-table.place.title") }}
    </BaseButton>
  </section>
</template>

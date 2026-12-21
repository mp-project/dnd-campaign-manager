<script setup lang="ts">
/**
 * "Meine Charaktere" on the player view's overview: the signed-in player's active characters with
 * portrait, classes and level, each opening its sheet. Without one the card says so and offers
 * creating one where the player may.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import { classLineOf } from "../model";
import { useCharacterPortraits } from "../portraits";
import { charactersQuery } from "../queries";
import { newRouteName, sheetRoute } from "../routes";
import CharacterPortrait from "./CharacterPortrait.vue";

const props = defineProps<{
  campaignId: string;
  /** The player may create characters here (right and writable campaign). */
  canCreate?: boolean;
}>();

const { t } = useAppI18n();
const route = useRoute();
const me = useMe();
const characters = useCampaignQuery(() => props.campaignId, (id) => charactersQuery(id));

const own = computed(() =>
  (characters.data.value ?? [])
    .filter((row) => row.playerId === me.data.value?.id && (row.view !== "FULL" || row.status !== "ARCHIVED"))
    .sort((a, b) => a.name.localeCompare(b.name)),
);
const portraitOf = useCharacterPortraits(
  computed(() => props.campaignId),
  computed(() => own.value.map((row) => row.assetId)),
);
const segment = computed(() => route.params.campaign as string);
</script>

<template>
  <SectionCard
    :title="t('characters.own.title')"
    icon="nav-mein-charakter"
  >
    <SkeletonSwitch
      v-if="characters.isPending.value"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="1"
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <InfoNote
      v-else-if="characters.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(characters.error.value)) }}
    </InfoNote>
    <div
      v-else-if="!own.length"
      class="flex flex-wrap items-center justify-between gap-3"
    >
      <p class="text-ink-2">
        {{ t("characters.own.empty") }}
      </p>
      <BaseButton
        v-if="canCreate"
        size="sm"
        icon="aktion-hinzufuegen"
        :to="{ name: newRouteName('player'), params: { campaign: segment } }"
      >
        {{ t("characters.create") }}
      </BaseButton>
    </div>
    <ul
      v-else
      class="flex flex-col gap-2"
    >
      <li
        v-for="row in own"
        :key="row.id"
      >
        <RouterLink
          :to="sheetRoute('player', segment, row.id)"
          class="flex items-center gap-3 rounded-control border border-line bg-parchment p-2.5 hover:border-gold"
        >
          <CharacterPortrait
            :campaign-id="campaignId"
            :name="row.name"
            :cover="portraitOf(row.assetId)"
            :size="48"
          />
          <span class="min-w-0 flex-1">
            <span class="name-link block truncate">{{ row.name }}</span>
            <span class="meta block truncate">{{ [row.species?.name, classLineOf(row)].filter(Boolean).join(" · ") }}</span>
          </span>
          <span
            v-if="row.level > 0"
            class="num shrink-0 text-[0.9375rem] text-ink-2"
          >{{ t("characters.own.level", { level: row.level }) }}</span>
        </RouterLink>
      </li>
    </ul>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * The own character in the bar at the bottom of the players' board (`#player-dock`): portrait,
 * classes and level, armor class, hit points with temporary ones; changed in the sheet it leads to.
 * The slot adds buttons. Without an own character only those.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import HpBar from "@/components/data/HpBar.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";

import { classLineOf } from "../model";
import { currentOwnCharacter, useOwnCharacters } from "../myCharacter";
import { useCharacterPortraits } from "../portraits";
import { characterQuery } from "../queries";
import { sheetRoute } from "../routes";
import CharacterPortrait from "./CharacterPortrait.vue";

const props = defineProps<{ campaignId: string }>();
defineSlots<{ default?(): unknown }>();

const { t } = useAppI18n();
const route = useRoute();
const { own } = useOwnCharacters(() => props.campaignId);
const row = computed(() => currentOwnCharacter(props.campaignId, own.value));
const query = useCampaignQuery(() => props.campaignId, (id) => characterQuery(id, row.value?.id ?? ""), () => !!row.value);
const character = computed(() => (query.data.value?.view === "FULL" ? query.data.value : null));
const hitPoints = computed(() => character.value?.state.hitPoints ?? null);
const armorClass = computed(() => character.value?.computed.sheet.armorClass?.value ?? null);
const portraitOf = useCharacterPortraits(
  computed(() => props.campaignId),
  computed(() => (row.value ? [row.value.assetId] : [])),
);
</script>

<template>
  <Teleport
    to="#player-dock"
    defer
  >
    <section
      class="px-1.5 pb-1.5 md:px-3 md:pb-2"
      :aria-label="t('characters.dock.label')"
    >
      <div class="flex items-center gap-2.5 rounded-card border border-gold/70 bg-navy-950 px-2.5 py-1.5 text-parchment shadow-soft md:gap-4 md:px-3">
        <template v-if="row">
          <CharacterPortrait
            :campaign-id="campaignId"
            :name="row.name"
            :cover="portraitOf(row.assetId)"
            :size="44"
          />
          <div class="hidden min-w-0 sm:block md:max-w-60">
            <p class="truncate font-heading text-[1.0625rem] leading-tight font-bold">
              {{ row.name }}
            </p>
            <p class="truncate text-[0.8125rem] text-parchment/75">
              {{ [classLineOf(row), row.level > 0 ? t("characters.own.level", { level: row.level }) : ""].filter(Boolean).join(" · ") }}
            </p>
          </div>
          <p
            v-if="armorClass !== null"
            class="flex shrink-0 items-center gap-1.5"
            :aria-label="t('characters.dock.armorClass', { value: armorClass })"
            :title="t('characters.dock.armorClass', { value: armorClass })"
          >
            <Icon
              name="ui-shield"
              :size="22"
              class="text-gold-light"
            />
            <b class="num font-heading text-[1.125rem]">{{ armorClass }}</b>
          </p>
          <div
            v-if="hitPoints"
            class="min-w-24 flex-1 md:max-w-64"
          >
            <p class="flex items-baseline gap-2 text-[0.8125rem] max-sm:justify-end sm:justify-between">
              <span class="truncate text-parchment/80 max-sm:sr-only">{{ t("characters.state.hitPoints") }}</span>
              <b class="num font-heading text-[1rem] whitespace-nowrap">{{ hitPoints.current }} / {{ hitPoints.max }}<span
                v-if="hitPoints.temp"
                class="text-[0.875rem]"
              > +{{ hitPoints.temp }}</span></b>
            </p>
            <HpBar
              :hp="hitPoints.current"
              :max="hitPoints.max"
              :temp="hitPoints.temp"
              :height="7"
              dark
            />
          </div>
        </template>
        <div class="ml-auto flex shrink-0 items-center gap-1.5">
          <BaseButton
            v-if="row"
            variant="outline-gold"
            icon="nav-mein-charakter"
            class="max-lg:gap-0!"
            :to="sheetRoute('player', route.params.campaign as string, row.id)"
            :aria-label="t('characters.dock.sheet')"
          >
            <span class="max-lg:hidden">{{ t("characters.dock.sheet") }}</span>
          </BaseButton>
          <slot />
        </div>
      </div>
    </section>
  </Teleport>
</template>

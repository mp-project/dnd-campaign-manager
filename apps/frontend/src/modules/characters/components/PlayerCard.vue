<script setup lang="ts">
/**
 * One member of the group with their characters (a player may have several): each opens its sheet.
 * Without a character the card says so and, for game master and editors, offers "Charakter
 * zuweisen". `own` marks the signed-in player's card on the group page.
 */
import { computed, ref } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Avatar from "@/components/base/Avatar.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";
import { initialsOf } from "@/core/ui/initials";
import type { AssetCover } from "@/modules/media/api";

import type { CharacterListItem } from "../api";
import { classLineOf } from "../model";
import CharacterPortrait from "./CharacterPortrait.vue";

const props = defineProps<{
  campaignId: string;
  name: string;
  /** Below the name instead of the number of characters (e.g. "Spielleitung"). */
  note?: string;
  characters: CharacterListItem[];
  coverOf: (assetId: string) => AssetCover | null;
  sheetOf: (character: CharacterListItem) => RouteLocationRaw;
  own?: boolean;
  canAssign?: boolean;
}>();
const emit = defineEmits<{ assign: [] }>();

const { t } = useAppI18n();
const open = ref(true);
const subtitle = computed(() => props.note ?? t("characters.group.count", props.characters.length, { count: props.characters.length }));
</script>

<template>
  <article
    class="card flex flex-col p-3"
    :class="own && 'border-gold ring-1 ring-gold'"
  >
    <header class="flex items-center gap-3">
      <Avatar
        :initials="initialsOf(name)"
        :size="40"
        :tone="own ? 'gold' : 'teal'"
      />
      <div class="min-w-0 flex-1">
        <h3 class="truncate text-[1.125rem]">
          {{ name }}<span
            v-if="own"
            class="ml-2 text-[0.8125rem] text-ink-2"
          >{{ t("characters.group.you") }}</span>
        </h3>
        <p class="text-[0.875rem] text-info">
          {{ subtitle }}
        </p>
      </div>
      <IconButton
        v-if="characters.length"
        :icon="open ? 'ui-chevron-up' : 'ui-chevron-down'"
        :icon-size="20"
        :label="open ? t('characters.group.collapse', { name }) : t('characters.group.expand', { name })"
        :aria-expanded="open"
        @click="open = !open"
      />
    </header>
    <ul
      v-if="open && characters.length"
      class="mt-3 flex flex-col gap-2"
    >
      <li
        v-for="character in characters"
        :key="character.id"
      >
        <RouterLink
          :to="sheetOf(character)"
          class="flex min-h-16 items-center gap-3 rounded-control border border-line bg-parchment p-2 hover:border-gold"
        >
          <CharacterPortrait
            :campaign-id="campaignId"
            :name="character.name"
            :cover="coverOf(character.assetId)"
            :size="48"
          />
          <span class="min-w-0">
            <span class="name-link block truncate text-[1rem]">{{ character.name }}</span>
            <span class="flex items-center gap-1.5 text-[0.875rem] text-ink-2">
              <Icon
                name="nav-charaktere"
                :size="16"
                class="shrink-0 text-gold"
              />
              <span class="truncate">{{ classLineOf(character) || t("characters.group.noClass") }}</span>
            </span>
          </span>
        </RouterLink>
      </li>
    </ul>
    <div
      v-else-if="!characters.length && !note"
      class="mt-3 flex flex-1 flex-col items-center justify-center gap-2 rounded-control border border-dashed border-gold p-4 text-center"
    >
      <Icon
        name="nav-charaktere"
        :size="32"
        class="text-ink-3"
      />
      <BaseButton
        v-if="canAssign"
        icon="aktion-hinzufuegen"
        @click="emit('assign')"
      >
        {{ t("characters.assign.title") }}
      </BaseButton>
      <p
        v-else
        class="meta"
      >
        {{ t("characters.group.none") }}
      </p>
    </div>
  </article>
</template>

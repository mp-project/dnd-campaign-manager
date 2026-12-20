<script setup lang="ts">
/**
 * Index flags at the right edge of the book: the content the scene names and the session prepared.
 * A flag shows its name when pointed at or focused and opens the content's window (again: closes it); the flags then
 * ride at that window's edge, the open one framed. Several of a kind share a flag (`FlagTray`). Those
 * without room stand behind the last one.
 */
import { computed, ref, useTemplateRef, watch } from "vue";

import DropdownMenu from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { closeContentPeek, contentPeekPlace, contentPeeks } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";

import type { TableReference } from "../references";
import { flagsOf } from "./flagGroups";
import FlagTray from "./FlagTray.vue";

const props = defineProps<{ references: readonly TableReference[]; height: number; width: number }>();

const { t } = useAppI18n();
const { campaignId } = useCurrentCampaign();
const FLAG = 48;
const room = computed(() => Math.max(1, Math.floor((props.height - 90) / FLAG)));
const flagged = computed(() => flagsOf(props.references));
const shown = computed(() => (flagged.value.length <= room.value ? flagged.value : flagged.value.slice(0, room.value - 1)));
const rest = computed(() =>
  flagged.value
    .slice(shown.value.length)
    .flatMap((flag) => flag.entries)
    .map(({ name, icon, open }) => ({ label: name, icon, action: open })),
);

const shownBeside = computed(() => contentPeeks.filter((entry) => entry.beside));
const openId = computed(() => shownBeside.value.at(-1)?.assetId ?? null);
function openOrClose(reference: TableReference): void {
  if (openId.value === reference.assetId) closeContentPeek(shownBeside.value[0]!.key);
  else reference.open();
}
const flags = useTemplateRef<HTMLElement>("flags");
const REST_OUTSIDE = 32;
/** How far the flags ride to stand at the window's edge. */
const ride = ref(0);
watch(
  () => [openId.value !== null, contentPeekPlace.value, props.height, props.width, props.references.length] as const,
  ([isOpen, place]) => {
    const book = flags.value?.offsetParent?.getBoundingClientRect();
    ride.value = isOpen && place && book ? place.getBoundingClientRect().left - (book.right + REST_OUTSIDE) : 0;
  },
  { flush: "post" },
);

const TONES: Record<string, string> = {
  NPC: "rose",
  PLAYER_CHARACTER: "rose",
  FACTION: "blue",
  LOCATION: "sand",
  QUEST: "gold",
  ITEM: "green",
  ENCOUNTER: "violet",
  MONSTER: "violet",
};
const toneOf = (assetType: string) => `flag-${TONES[assetType] ?? "sand"}`;
</script>

<template>
  <nav
    v-if="references.length"
    ref="flags"
    class="peek-window-rider absolute top-9 -right-8 z-20"
    :class="{ 'is-riding': ride }"
    :style="{ transform: `translateX(${ride}px)` }"
    :aria-label="t('game-table.flags.label')"
  >
    <ul class="grid gap-1.5">
      <li
        v-for="{ assetType, entries: [entry, ...more], entries } in shown"
        :key="assetType"
        :class="toneOf(assetType)"
      >
        <FlagTray
          v-if="more.length && campaignId"
          :campaign-id="campaignId"
          :entries="entries"
          :open-id="openId"
          @choose="openOrClose"
        />
        <button
          v-else-if="entry"
          type="button"
          class="flag relative flex h-10.5 w-12 items-center justify-center shadow-soft"
          :class="openId === entry.assetId && 'is-open'"
          :aria-expanded="openId === entry.assetId"
          :aria-label="entry.name"
          data-track="game-table.flag.open"
          @click="openOrClose(entry)"
        >
          <Icon
            :name="entry.icon"
            :size="20"
          />
          <span
            class="flag-name absolute top-0 right-full flex h-full max-w-60 items-center rounded-l-control pr-1.5 pl-3 text-[0.875rem] font-semibold whitespace-nowrap shadow-soft"
            aria-hidden="true"
          ><span class="truncate">{{ entry.name }}</span></span>
        </button>
      </li>
      <li v-if="rest.length">
        <DropdownMenu :items="rest">
          <template #trigger="{ toggle, open }">
            <button
              type="button"
              class="flag flag-sand flex h-10.5 w-12 items-center justify-center text-[0.875rem] font-semibold shadow-soft"
              :aria-label="t('game-table.flags.more', rest.length, { count: rest.length })"
              :aria-expanded="open"
              aria-haspopup="menu"
              data-track="game-table.flag.more"
              @click="toggle"
            >
              +{{ rest.length }}
            </button>
          </template>
        </DropdownMenu>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
:deep(.flag) {
  border-radius: 0 var(--radius-control) var(--radius-control) 0;
  background: var(--flag);
  color: var(--flag-ink);
  transition: transform 200ms var(--motion-ease-out);
}
:deep(.flag:hover),
:deep(.flag:focus-visible) {
  transform: translateX(4px);
}
.is-riding :deep(.flag) {
  border-radius: var(--radius-control) 0 0 var(--radius-control);
}
.is-riding :deep(.flag:is(:hover, :focus-visible)) {
  transform: none;
}
:deep(.flag.is-open) {
  outline: 2px solid var(--color-gold);
  outline-offset: -2px;
}
.flag-name {
  background: var(--flag);
  opacity: 0;
  transform: translateX(10px);
  pointer-events: none;
  transition:
    opacity 150ms ease,
    transform 200ms var(--motion-ease-out);
}
.flag:hover .flag-name,
.flag:focus-visible .flag-name {
  opacity: 1;
  transform: none;
}
.flag-rose {
  --flag: var(--color-tag-rose);
  --flag-ink: var(--color-tag-rose-ink);
}
.flag-blue {
  --flag: var(--color-tag-blue);
  --flag-ink: var(--color-tag-blue-ink);
}
.flag-sand {
  --flag: var(--color-tag-sand);
  --flag-ink: var(--color-tag-sand-ink);
}
.flag-gold {
  --flag: var(--color-tag-gold);
  --flag-ink: var(--color-tag-gold-ink);
}
.flag-green {
  --flag: var(--color-tag-green);
  --flag-ink: var(--color-tag-green-ink);
}
.flag-violet {
  --flag: var(--color-tag-violet);
  --flag-ink: var(--color-tag-violet-ink);
}
:root[data-reduced-motion] :deep(.flag),
:root[data-reduced-motion] .flag-name {
  transition: none;
}
</style>

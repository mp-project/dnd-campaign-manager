<script setup lang="ts">
/**
 * The flag of several contents of a kind, with their number. Pointed at, tapped or opened by key it
 * shows them as round pictures with their names, those of the current scene apart from the prepared
 * ones; the pictures load only then.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";

import Avatar from "@/components/base/Avatar.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { initialsOf } from "@/core/ui/initials";
import { assetCoversQuery } from "@/modules/media/queries";
import MediaImage from "@/modules/media/components/MediaImage.vue";

import { useShownOnBoard } from "../boardShown";
import ShownMark from "../components/ShownMark.vue";
import type { TableReference } from "../references";

const props = defineProps<{ campaignId: string; entries: readonly TableReference[]; openId: string | null }>();
const emit = defineEmits<{ choose: [entry: TableReference] }>();

const { t } = useAppI18n();
const PEOPLE = new Set(["NPC", "PLAYER_CHARACTER"]);
const LEAVE_MS = 180;

const root = useTemplateRef<HTMLElement>("root");
const tray = useTemplateRef<HTMLElement>("tray");
const open = ref(false);
const used = ref(false);
const lift = ref(0);
const first = computed(() => props.entries[0]!);
const board = useShownOnBoard(() => props.campaignId);
const parts = computed(() =>
  [
    { id: "scene", label: t("game-table.flags.inScene"), entries: props.entries.filter((entry) => entry.inScene) },
    { id: "prepared", label: t("game-table.flags.prepared"), entries: props.entries.filter((entry) => !entry.inScene) },
  ].filter((part) => part.entries.length),
);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, props.entries.map((entry) => entry.assetId).slice(0, 100)),
    enabled: used.value,
  })),
);

let leaving: ReturnType<typeof setTimeout> | undefined;
function show(): void {
  clearTimeout(leaving);
  open.value = true;
}
function hide(): void {
  clearTimeout(leaving);
  open.value = false;
}
function leave(event: PointerEvent): void {
  if (event.pointerType === "mouse") leaving = setTimeout(hide, LEAVE_MS);
}
/** The mouse opened it already by pointing. */
function press(event: MouseEvent): void {
  if (open.value && (event as PointerEvent).pointerType !== "mouse") hide();
  else show();
}
function escape(event: KeyboardEvent): void {
  if (!open.value) return;
  event.preventDefault();
  hide();
  root.value?.querySelector("button")?.focus();
}
function choose(entry: TableReference): void {
  hide();
  emit("choose", entry);
}
const onPress = (event: PointerEvent) => {
  if (!root.value?.contains(event.target as Node)) hide();
};

watch(open, async (isOpen) => {
  document.removeEventListener("pointerdown", onPress, true);
  if (!isOpen) return;
  document.addEventListener("pointerdown", onPress, true);
  used.value = true;
  lift.value = 0;
  await nextTick();
  const room = root.value?.closest("[data-book-room]")?.getBoundingClientRect();
  const box = tray.value?.getBoundingClientRect();
  if (room && box) lift.value = Math.max(0, box.bottom - room.bottom + 12);
});
onBeforeUnmount(() => {
  clearTimeout(leaving);
  document.removeEventListener("pointerdown", onPress, true);
});
</script>

<template>
  <div
    ref="root"
    class="relative"
    @pointerenter="$event.pointerType === 'mouse' && show()"
    @pointerleave="leave"
    @keydown.esc="escape"
  >
    <button
      type="button"
      class="flag relative flex h-10.5 w-12 items-center justify-center shadow-soft"
      :class="entries.some((entry) => entry.assetId === openId) && 'is-open'"
      :aria-expanded="open"
      :aria-label="t('game-table.flags.group', { kind: first.kind, count: entries.length })"
      data-track="game-table.flag.group"
      @click="press"
    >
      <ShownMark v-if="entries.some((entry) => board.isShown(entry.assetId))" />
      <Icon
        :name="first.icon"
        :size="20"
      />
      <span
        class="num absolute top-0.5 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] leading-none font-bold text-parchment-card"
        aria-hidden="true"
      >{{ entries.length }}</span>
    </button>
    <Transition name="tray">
      <div
        v-if="open"
        ref="tray"
        class="tray scroll-thin-light absolute right-full grid max-h-[70dvh] w-max max-w-[22.5rem] gap-3 overflow-y-auto rounded-card border border-gold bg-parchment-card p-3 text-ink shadow-drawer"
        :style="{ top: `${-lift}px` }"
      >
        <p class="font-heading text-[1.0625rem] font-bold text-heading">
          {{ first.kind }}
        </p>
        <section
          v-for="part in parts"
          :key="part.id"
          class="grid gap-1.5"
          :aria-label="part.label"
        >
          <p
            class="meta"
            aria-hidden="true"
          >
            {{ part.label }} · {{ part.entries.length }}
          </p>
          <ul class="flex flex-wrap gap-1">
            <li
              v-for="entry in part.entries"
              :key="entry.assetId"
            >
              <button
                type="button"
                class="face flex w-26 flex-col items-center gap-1 rounded-control p-1.5 hover:bg-parchment-sunk"
                :aria-expanded="openId === entry.assetId"
                :class="openId === entry.assetId && 'is-open'"
                :title="entry.name"
                data-track="game-table.flag.open"
                @click="choose(entry)"
              >
                <span
                  v-if="board.isShown(entry.assetId)"
                  class="relative -mb-1 self-end"
                ><ShownMark /></span>
                <span class="face-picture flex size-13 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/60 bg-parchment-sunk text-brand">
                  <MediaImage
                    v-if="covers.data.value?.get(entry.assetId)"
                    :campaign-id="campaignId"
                    :media-id="covers.data.value.get(entry.assetId)!.mediaId"
                    :crop="covers.data.value.get(entry.assetId)!.crop"
                    alt=""
                    variant="thumbnail"
                    class="size-full"
                  />
                  <Avatar
                    v-else-if="PEOPLE.has(entry.assetType)"
                    :initials="initialsOf(entry.name)"
                    tone="burgundy"
                    :size="52"
                  />
                  <Icon
                    v-else
                    :name="entry.icon"
                    :size="24"
                  />
                </span>
                <span class="line-clamp-2 w-full text-center text-[0.75rem] leading-tight font-semibold break-words hyphens-auto">{{ entry.name }}</span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* Uncropped portraits: faces stand in the upper part. */
.face-picture :deep(img) {
  object-position: 50% 15%;
}
.face.is-open .face-picture,
.face:hover .face-picture {
  outline: 2px solid var(--color-gold);
  outline-offset: 2px;
}
.tray-enter-active,
.tray-leave-active {
  transition:
    opacity 140ms ease,
    transform 220ms var(--motion-ease-out);
}
.tray-enter-from,
.tray-leave-to {
  opacity: 0;
  transform: translateX(14px);
}
:root[data-reduced-motion] :is(.tray-enter-active, .tray-leave-active) {
  transition: none;
}
</style>

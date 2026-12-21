<script setup lang="ts">
/**
 * The game table on phones, like an app: the open chapter on the whole width below its name, one
 * thing under the other, or a player's character with the way back to it, and the wheel bottom right for chapters and content.
 */
import { computed, useTemplateRef, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import { TABLE_CHAPTERS, type TableChapters } from "../chapters";
import type { TableReference } from "../references";
import type { TableCharacters } from "../tableCharacters";
import TableWheel from "./TableWheel.vue";

const props = defineProps<{ campaignId: string; characters: TableCharacters; chapters: TableChapters; references: readonly TableReference[]; visitId: string | null }>();
defineSlots<{ default(): unknown; character(): unknown }>();

// i18n-dynamic: game-table.chapters.*
const { t } = useAppI18n();
const scroller = useTemplateRef<HTMLElement>("scroller");
const chapter = computed(() => TABLE_CHAPTERS.find((entry) => entry.id === props.chapters.current.value)!);
const character = computed(() => props.characters.open.value);
const page = computed(() => character.value?.id ?? `${chapter.value.id}:${chapter.value.id === "scene" ? props.visitId : ""}`);
watch(page, () => scroller.value?.scrollTo({ top: 0 }), { flush: "post" });
</script>

<template>
  <div
    ref="scroller"
    class="parchment on-parchment scroll-thin-light h-full overflow-x-hidden overflow-y-auto"
  >
    <p class="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-parchment/95 px-4 py-2 text-[0.875rem] font-semibold text-brand">
      <button
        v-if="character"
        type="button"
        class="-my-2 flex min-h-11 items-center gap-2"
        data-track="game-table.character.back"
        @click="characters.close()"
      >
        <Icon
          name="ui-chevron-left"
          :size="18"
        />{{ t("game-table.characters.back", { chapter: t(`game-table.chapters.${chapter.id}`) }) }}
      </button>
      <template v-else>
        <Icon
          :name="chapter.icon"
          :size="18"
        />{{ t(`game-table.chapters.${chapter.id}`) }}
      </template>
    </p>
    <div
      :key="page"
      class="chapter px-4 pt-4 pb-28"
    >
      <slot
        v-if="character"
        name="character"
      />
      <slot v-else />
    </div>
    <TableWheel
      :campaign-id="campaignId"
      :characters="characters"
      :chapters="chapters"
      :references="references"
    />
  </div>
</template>

<style scoped>
.chapter {
  animation: chapter-in 260ms var(--motion-ease-out);
}
/* The bar above names the chapter already. */
.chapter :deep(.chapter-title) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@keyframes chapter-in {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}
:root[data-reduced-motion] .chapter {
  animation: none;
}
</style>

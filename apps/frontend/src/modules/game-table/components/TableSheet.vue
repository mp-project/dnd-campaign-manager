<script setup lang="ts">
/**
 * The game table as one sheet to scroll (chosen in the campaign's settings): the chapters in a row,
 * the scene with the way the group took above it and group and preparation beside it.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import ParchmentFrame from "@/components/layout/ParchmentFrame.vue";
import { useAppI18n } from "@/core/i18n";
import type { FullSession } from "@/modules/sessions/api";

import type { GameTableActions } from "../actions";
import type { GameTable } from "../api";
import { TABLE_CHAPTERS, type TableChapters } from "../chapters";
import GroupWhereabouts from "./GroupWhereabouts.vue";
import ScenePath from "./ScenePath.vue";
import SessionPreparation from "./SessionPreparation.vue";

defineProps<{ campaignId: string; table: GameTable; session: FullSession | null; actions: GameTableActions; chapters: TableChapters }>();
const emit = defineEmits<{ enter: [] }>();
defineSlots<{ default(): unknown }>();

// i18n-dynamic: game-table.chapters.*
const { t } = useAppI18n();
</script>

<template>
  <div class="scroll-thin-light h-full overflow-x-hidden overflow-y-auto p-1">
    <ParchmentFrame class="min-h-full px-8 pt-5 pb-8">
      <div class="@container">
        <div class="mx-auto grid max-w-[85rem] gap-5">
          <nav
            class="flex flex-wrap gap-1.5 border-b border-line pb-3"
            :aria-label="t('game-table.chapters.label')"
          >
            <BaseButton
              v-for="chapter in TABLE_CHAPTERS"
              :key="chapter.id"
              size="sm"
              :variant="chapters.wanted.value === chapter.id ? 'primary' : 'ghost'"
              :icon="chapter.icon"
              :loading="chapters.status[chapter.id] === 'loading'"
              :aria-current="chapters.current.value === chapter.id ? 'page' : undefined"
              @pointerenter="chapters.prepare(chapter.id)"
              @click="chapters.open(chapter.id)"
            >
              {{ t(`game-table.chapters.${chapter.id}`) }}
            </BaseButton>
          </nav>
          <template v-if="chapters.current.value === 'scene'">
            <ScenePath
              :campaign-id="campaignId"
              :table="table"
              :actions="actions"
            />
            <div class="grid items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
              <slot />
              <aside
                class="grid gap-6"
                :aria-label="t('game-table.side.label')"
              >
                <GroupWhereabouts
                  :campaign-id="campaignId"
                  :table="table"
                  @enter="emit('enter')"
                />
                <SessionPreparation
                  v-if="session"
                  :session="session"
                />
              </aside>
            </div>
          </template>
          <slot v-else />
        </div>
      </div>
    </ParchmentFrame>
  </div>
</template>

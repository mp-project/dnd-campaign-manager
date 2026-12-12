<script setup lang="ts">
/**
 * A free place a scene can be put on while it is moved by tapping (phones, keyboard): after the
 * last scene of a row, or a new row below an act. A button as big as a scene card.
 */
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import type { DropTarget } from "../../canvasArrange";
import { SCENE_CARD } from "../../canvasLayout";

export type DropTargetData = { target: DropTarget; choose: () => void };

defineProps<{ data: DropTargetData }>();

const { t } = useAppI18n();
</script>

<template>
  <button
    type="button"
    class="nodrag nopan flex flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed border-primary bg-primary-soft/70 px-3 text-center text-sm font-semibold text-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-primary"
    :style="{ width: `${SCENE_CARD.width}px`, height: `${SCENE_CARD.height}px` }"
    @click.stop="data.choose()"
  >
    <Icon
      name="aktion-hinzufuegen"
      :size="20"
    />
    {{ data.target.kind === "end" ? t("storylines.canvas.taps.end") : t("storylines.canvas.taps.row") }}
  </button>
</template>

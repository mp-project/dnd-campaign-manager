<script setup lang="ts">
/**
 * A scene on the storyline canvas: kind or end as a coloured head, name, summary, place, its
 * outcomes as chips and how many ways lead in and on. The start is set off in navy, ends in gold.
 * A scene of another act beside the focused one is dimmed and names its act.
 *
 * With `editable`, the selected scene shows a "+" on its right: pulled to another scene it draws a
 * new way (a click on it, then on a scene, does the same). While a way is being drawn or moved the
 * whole card takes it (`scene-drop`), so it can be let go anywhere on the scene.
 */
import { Handle, Position } from "@vue-flow/core";
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";

import type { StorylineSectionSummary } from "../../api";
import { SCENE_CARD } from "../../canvasLayout";
import { sectionLookOf } from "../../model";

export type SceneNodeData = {
  section: StorylineSectionSummary;
  neighbour: boolean;
  /** The act of a neighbour, by title. */
  actTitle: string | null;
  locationName: string | null;
  waysIn: number;
  waysOut: number;
  /** Lies on a way of the selected scene. */
  related: boolean;
  /** Moved, not saved yet. */
  moved: boolean;
  /** Ways may start here (the canvas is editable and the scene is no end). */
  editable: boolean;
  /** Ways may end here (the canvas is editable). */
  droppable: boolean;
  /** While a scene is moved or a way drawn by tapping: what tapping this one does. */
  tapHint: "insert" | "connect" | "self" | null;
};

const props = defineProps<{ data: SceneNodeData; selected?: boolean }>();
const emit = defineEmits<{ open: [section: StorylineSectionSummary] }>();

const { t } = useAppI18n();
const section = computed(() => props.data.section);
const look = computed(() => sectionLookOf(section.value));
const head = computed(() => {
  // i18n-dynamic: storylines.endKinds.*
  if (section.value.kind === "END" && section.value.endKind) return t(`storylines.endKinds.${section.value.endKind}`);
  // i18n-dynamic: storylines.kinds.*
  return t(`storylines.kinds.${section.value.kind}`);
});
const headClass = computed(() =>
  section.value.kind === "START" ? "bg-navy-900 text-parchment-card" : section.value.kind === "END" ? "bg-earth text-parchment-card" : "bg-primary text-parchment-card",
);
const footer = computed(() =>
  section.value.kind === "END"
    ? t("storylines.canvas.waysHere", props.data.waysIn, { count: props.data.waysIn })
    : t("storylines.canvas.ways", { in: props.data.waysIn, out: props.data.waysOut }),
);
</script>

<template>
  <article
    class="scene-node relative flex flex-col overflow-hidden rounded-card border bg-parchment-card shadow-soft transition-shadow"
    :class="[
      selected ? 'border-primary ring-2 ring-primary' : data.related ? 'border-gold ring-2 ring-gold/60' : 'border-line',
      data.neighbour && 'opacity-60',
      data.moved && 'outline-2 outline-offset-4 outline-gold outline-dashed',
      data.tapHint === 'self' && 'outline-4 outline-offset-4 outline-primary',
      (data.tapHint === 'insert' || data.tapHint === 'connect') && 'cursor-pointer outline-2 outline-offset-2 outline-primary/60 outline-dashed',
    ]"
    :style="{ width: `${SCENE_CARD.width}px`, height: `${SCENE_CARD.height}px` }"
  >
    <Handle
      type="target"
      :position="Position.Left"
      :connectable="false"
      class="scene-handle"
    />
    <Handle
      id="drop"
      type="target"
      :position="Position.Left"
      :connectable="data.droppable"
      class="scene-drop"
    />
    <p
      v-if="data.tapHint === 'insert' || data.tapHint === 'connect'"
      class="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-primary px-3 py-1 text-center text-sm font-semibold text-parchment-card"
    >
      {{ data.tapHint === "insert" ? t("storylines.canvas.taps.insert") : t("storylines.canvas.taps.connect") }}
    </p>
    <p
      class="flex shrink-0 items-center gap-1.5 px-3 py-1 text-sm font-semibold"
      :class="headClass"
    >
      <Icon
        :name="look.icon"
        :size="16"
      />
      <span class="truncate">{{ data.neighbour && data.actTitle ? `${head} · ${data.actTitle}` : head }}</span>
    </p>
    <div class="flex min-h-0 flex-1 flex-col px-3 pt-1.5 pb-1.5">
      <div class="flex items-start gap-1">
        <h3 class="min-w-0 flex-1 truncate font-heading text-lg leading-tight text-heading">
          {{ section.name }}
        </h3>
        <IconButton
          icon="aktion-ansehen"
          size="sm"
          class="nodrag nopan -mt-1 -mr-2 shrink-0 text-brand"
          :label="t('storylines.canvas.view', { name: section.name })"
          @click.stop="emit('open', section)"
        />
      </div>
      <p
        v-if="section.summary"
        class="line-clamp-1 text-sm text-ink-2"
      >
        {{ section.summary }}
      </p>
      <p
        v-if="data.locationName"
        class="flex items-center gap-1 truncate text-sm text-ink-3"
      >
        <Icon
          name="ui-pin"
          :size="14"
          class="shrink-0"
        />
        <span class="truncate">{{ data.locationName }}</span>
      </p>
      <div
        v-if="section.outcomes.length > 0"
        class="mt-1 flex h-6 flex-wrap gap-1 overflow-hidden"
      >
        <span
          v-for="outcome in section.outcomes"
          :key="outcome.key"
          class="inline-flex h-6 items-center rounded-full border border-gold/70 bg-parchment px-2 text-xs font-semibold text-heading"
        >{{ outcome.label }}</span>
      </div>
      <p class="mt-auto truncate border-t border-line pt-1 text-xs text-ink-3">
        {{ footer }}
      </p>
    </div>
    <Handle
      type="source"
      :position="Position.Right"
      :connectable="data.editable"
      class="scene-plus"
      :class="selected && data.editable ? 'scene-plus-shown' : 'scene-handle'"
      :title="data.editable ? t('storylines.canvas.newWay') : undefined"
    >
      <Icon
        v-if="selected && data.editable"
        name="aktion-hinzufuegen"
        :size="20"
        class="pointer-events-none"
      />
    </Handle>
  </article>
</template>

<style scoped>
.scene-handle {
  opacity: 0;
  pointer-events: none;
}
</style>

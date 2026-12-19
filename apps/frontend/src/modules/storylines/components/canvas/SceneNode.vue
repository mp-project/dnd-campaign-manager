<script setup lang="ts">
/**
 * A scene on the storyline canvas: a picture strip (its cover, else a pattern with the kind's sign),
 * a head line naming kind and route in the route's colour (ends in earth), name, summary, place, its
 * outcomes as chips (an end: the storyline it leads into) and how many ways lead in and on. The start is a navy card with gold, without
 * picture. A scene of another act beside the focused one is dimmed and names its act.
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
import type { PictureCrop } from "@/modules/media/api";
import MediaImage from "@/modules/media/components/MediaImage.vue";

import type { StorylineSectionSummary } from "../../api";
import { SCENE_CARD } from "../../canvasLayout";
import { sectionLookOf, sideNoteKeys } from "../../model";

export type SceneNodeData = {
  section: StorylineSectionSummary;
  neighbour: boolean;
  /** The act of a neighbour, by title. */
  actTitle: string | null;
  locationName: string | null;
  /** An end: the storyline it leads into, by name. */
  nextName: string | null;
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
  /** The route every way into it belongs to, if they share one. */
  route: { name: string; color: string } | null;
  /** Its cover picture, if it has one. */
  cover: { campaignId: string; mediaId: string; crop: PictureCrop | null; alt: string } | null;
};

const props = defineProps<{ data: SceneNodeData; selected?: boolean }>();
const emit = defineEmits<{ open: [section: StorylineSectionSummary] }>();

const { t } = useAppI18n();
const section = computed(() => props.data.section);
const look = computed(() => sectionLookOf(section.value));
const isStart = computed(() => section.value.kind === "START");
const kind = computed(() => {
  // i18n-dynamic: storylines.endKinds.*
  if (section.value.kind === "END" && section.value.endKind) return t(`storylines.endKinds.${section.value.endKind}`);
  // i18n-dynamic: storylines.kinds.*
  return t(`storylines.kinds.${section.value.kind}`);
});
const head = computed(() => {
  if (props.data.neighbour && props.data.actTitle) return `${kind.value} · ${props.data.actTitle}`;
  return section.value.kind === "SCENE" && props.data.route ? `${kind.value} · ${props.data.route.name}` : kind.value;
});
const side = computed(() => section.value.kind === "SIDE");
const tone = computed(() =>
  section.value.kind === "END" || side.value ? `tone-${section.value.kind}` : `tone-${props.data.route?.color ?? "BURGUNDY"}`,
);
const footer = computed(() => {
  const ways = side.value
    ? sideNoteKeys(section.value).map((key) => t(key)).join(" · ")
    : section.value.kind === "END"
      ? t("storylines.canvas.waysHere", props.data.waysIn, { count: props.data.waysIn })
      : t("storylines.canvas.ways", { in: props.data.waysIn, out: props.data.waysOut });
  const variants = section.value.variantCount;
  return variants > 0 ? `${ways} · ${t("storylines.variants.cardCount", variants, { count: variants })}` : ways;
});
</script>

<template>
  <article
    class="scene-node relative flex flex-col overflow-hidden rounded-card border shadow-soft transition-shadow"
    :class="[
      isStart ? 'border-gold bg-navy-900 text-parchment-card' : 'bg-parchment-card',
      selected ? 'border-primary ring-2 ring-primary' : data.related ? 'border-gold ring-2 ring-gold/60' : !isStart && 'border-line hover:shadow-drawer',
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
      :connectable="data.droppable && !side"
      class="scene-drop"
    />
    <p
      v-if="data.tapHint === 'insert' || data.tapHint === 'connect'"
      class="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-primary px-3 py-1 text-center text-sm font-semibold text-parchment-card"
    >
      {{ data.tapHint === "insert" ? t("storylines.canvas.taps.insert") : t("storylines.canvas.taps.connect") }}
    </p>
    <template v-if="!isStart">
      <div
        class="scene-strip relative h-12 shrink-0 overflow-hidden"
        :class="`strip-${section.kind}`"
      >
        <MediaImage
          v-if="data.cover"
          :campaign-id="data.cover.campaignId"
          :media-id="data.cover.mediaId"
          :alt="data.cover.alt"
          :crop="data.cover.crop"
          variant="thumbnail"
          fit="contain"
          :class="data.cover.crop ? 'mx-auto aspect-square h-full' : 'size-full'"
        />
        <Icon
          v-else
          :name="look.icon"
          :size="24"
          class="absolute top-1/2 left-1/2 -translate-1/2 opacity-40"
        />
      </div>
      <p
        class="eyebrow flex shrink-0 items-center gap-1.5 px-3 py-1.5"
        :class="tone"
      >
        <Icon
          :name="look.icon"
          :size="14"
          class="shrink-0"
        />
        <span class="truncate">{{ head }}</span>
      </p>
    </template>
    <div class="flex min-h-0 flex-1 flex-col px-4 pt-2 pb-2">
      <p
        v-if="isStart"
        class="eyebrow flex items-center gap-1.5 pt-1 text-gold-light"
      >
        <Icon
          :name="look.icon"
          :size="14"
        />
        {{ head }}
      </p>
      <div class="flex items-start gap-1">
        <h3
          class="min-w-0 flex-1 truncate font-heading text-xl leading-tight font-bold"
          :class="isStart ? 'text-parchment-card' : 'text-heading'"
        >
          {{ section.name }}
        </h3>
        <IconButton
          icon="aktion-ansehen"
          size="sm"
          class="nodrag nopan -mt-1 -mr-2 shrink-0"
          :class="isStart ? 'text-gold-light' : 'text-brand'"
          :label="t('storylines.canvas.view', { name: section.name })"
          @click.stop="emit('open', section)"
        />
      </div>
      <p
        v-if="section.summary"
        class="mt-1 text-sm leading-snug"
        :class="[isStart ? 'line-clamp-4 text-parchment-card/85' : 'line-clamp-2 text-ink-2']"
      >
        {{ section.summary }}
      </p>
      <p
        v-if="data.locationName"
        class="mt-1 flex items-center gap-1 truncate text-sm"
        :class="isStart ? 'text-parchment-card/85' : 'text-ink-3'"
      >
        <Icon
          name="ui-pin"
          :size="14"
          class="shrink-0"
        />
        <span class="truncate">{{ data.locationName }}</span>
      </p>
      <p
        v-if="data.nextName"
        class="mt-1 flex items-center gap-1 truncate text-sm font-semibold text-earth"
      >
        <Icon
          name="aktion-weiter"
          :size="14"
          class="shrink-0"
        />
        <span class="truncate">{{ t("storylines.canvas.continuesIn", { name: data.nextName }) }}</span>
      </p>
      <div
        v-if="section.outcomes.length > 0"
        class="mt-1.5 flex h-6 flex-wrap gap-1 overflow-hidden"
      >
        <span
          v-for="outcome in section.outcomes"
          :key="outcome.key"
          class="inline-flex h-6 items-center gap-1 rounded-full border border-gold/70 px-2 text-xs font-semibold"
          :class="isStart ? 'bg-navy-950 text-parchment-card' : 'bg-parchment text-heading'"
        >{{ outcome.label }}</span>
      </div>
      <p
        class="mt-auto truncate border-t pt-1.5 text-xs"
        :class="isStart ? 'border-gold/40 text-parchment-card/80' : 'border-line text-ink-3'"
      >
        {{ footer }}
      </p>
    </div>
    <Handle
      type="source"
      :position="Position.Right"
      :connectable="data.editable && !side"
      class="scene-plus"
      :class="selected && data.editable && !side ? 'scene-plus-shown' : 'scene-handle'"
      :title="data.editable && !side ? t('storylines.canvas.newWay') : undefined"
    >
      <Icon
        v-if="selected && data.editable && !side"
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

/* A scene without picture: a quiet pattern in the kind's tone. */
.scene-strip {
  color: var(--color-heading);
  background-image:
    repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-gold) 28%, transparent) 0 2px, transparent 2px 12px),
    linear-gradient(var(--color-parchment-sunk), var(--color-parchment));
}

.strip-END {
  color: var(--color-earth);
  background-image:
    repeating-linear-gradient(45deg, color-mix(in srgb, var(--color-earth) 22%, transparent) 0 2px, transparent 2px 10px),
    linear-gradient(var(--color-gold-soft), var(--color-parchment));
}

.strip-SIDE {
  color: var(--color-tag-blue-ink);
  background-image:
    repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-tag-blue-ink) 18%, transparent) 0 2px, transparent 2px 12px),
    linear-gradient(var(--color-tag-blue), var(--color-parchment));
}

/* The head line in the colour of the scene's route (a side scene, on no way, in its own blue). */
.tone-SIDE { background: var(--color-tag-blue); color: var(--color-tag-blue-ink); }
.tone-BURGUNDY { background: var(--color-primary); color: var(--color-parchment-card); }
.tone-BLUE { background: var(--color-tag-blue-ink); color: var(--color-parchment-card); }
.tone-GREEN { background: var(--color-ok); color: var(--color-parchment-card); }
.tone-GOLD { background: var(--color-gold); color: var(--color-navy-950); }
.tone-VIOLET { background: var(--color-violet); color: var(--color-parchment-card); }
.tone-SAND { background: var(--color-tag-sand-ink); color: var(--color-parchment-card); }
.tone-ROSE { background: var(--color-tag-rose-ink); color: var(--color-parchment-card); }
.tone-TEAL { background: var(--color-avatar-teal); color: var(--color-parchment-card); }
.tone-END { background: var(--color-earth); color: var(--color-parchment-card); }
</style>

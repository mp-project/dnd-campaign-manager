<script setup lang="ts">
/**
 * Beside the canvas: what is selected, in full.
 *
 * - A scene: kind, act, place, outcomes, its ways on and in, each with its condition in short, and
 *   what should follow it (effects, loaded with the scene);
 *   a way selects it, the scene opens as a peek.
 * - A way: from and to (each selecting its scene), the outcomes it is taken at, its route, the whole
 *   condition as a tree (`ConditionTree`) and its note. With `editable` its outcomes, route, note and
 *   (through the condition editor) condition
 *   are changed here and it can be removed; like everything on the canvas that only changes the
 *   page's draft (`change-way`, `remove-way`) until it is saved.
 *
 * - An act's band: its title, scenes and summary; with `editable` the room it is given beyond its
 *   scenes (columns to the right, rows below), as on the band's grips (`act-room`).
 *
 * Nothing selected: a hint how to select.
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import CloseButton from "@/components/base/CloseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import type { CampaignFlag } from "@/modules/campaign-state/api";

import { MAX_ACT_ROOM } from "../../actRooms";
import type { Storyline, StorylineSectionSummary } from "../../api";
import type { Way } from "../../canvasDraft";
import type { CanvasTaps } from "../../canvasArrange";
import { storylineSectionQuery } from "../../queries";
import SectionEffects from "../SectionEffects.vue";
import { type ActRoom, type ActRooms, actKeyOf, activeSections, type CanvasSelection, LOOSE_ACT } from "../../canvasLayout";
import { type ConditionNames, useConditionText } from "../../conditions";
import { LIMITS } from "../../editorShared";
import { ROUTE_COLOR_DOT, sectionLookOf } from "../../model";
import ConditionTree from "../ConditionTree.vue";

const props = defineProps<{
  storyline: Storyline;
  flags: readonly Pick<CampaignFlag, "id" | "name">[];
  /** Ways may be changed and removed (into the page's draft), acts given room. */
  editable?: boolean;
  /** Extra room acts were given by hand. */
  rooms?: ActRooms;
}>();
const selection = defineModel<CanvasSelection>("selection", { default: null });
const emit = defineEmits<{
  open: [section: StorylineSectionSummary];
  "change-way": [key: string, patch: Partial<Pick<Way, "outcomeKeys" | "routeKey" | "note">>];
  /** Write the way's condition in the condition editor. */
  "edit-condition": [key: string];
  "remove-way": [key: string];
  /** A way's start or end changed through its selects. */
  reconnect: [key: string, from: string, to: string];
  /** Move the scene or draw a way from it by tapping a target on the canvas. */
  "start-taps": [taps: CanvasTaps];
  /** An act is given other room beyond its scenes. */
  "act-room": [actKey: string, room: ActRoom];
  /** A new scene in the act (null: in no act), written in the editor over the canvas. */
  "add-scene": [actKey: string | null];
  /** The scene in the editor over the canvas. */
  "edit-scene": [section: StorylineSectionSummary];
}>();

const { t } = useAppI18n();
const names = computed<ConditionNames>(() => ({ sections: props.storyline.sections, references: props.storyline.references, flags: props.flags }));
const conditionText = useConditionText(() => names.value);

const sectionOf = (id: string) => props.storyline.sections.find((section) => section.id === id);
const nameOf = (id: string) => sectionOf(id)?.name ?? t("common.reference.unknown");
const routeOf = (key: string | null) => (key ? props.storyline.routes.find((route) => route.key === key) : undefined);
const outcomeLabels = (sectionId: string, keys: string[]) => {
  const outcomes = sectionOf(sectionId)?.outcomes ?? [];
  return keys.map((key) => outcomes.find((outcome) => outcome.key === key)?.label ?? key);
};
const actTitle = (key: string | null) =>
  (key ? props.storyline.acts.find((act) => act.key === key)?.title : undefined) ?? t("storylines.tree.noAct");
const referenceName = (assetId: string | null) =>
  assetId ? (props.storyline.references.find((reference) => reference.assetId === assetId)?.name ?? t("common.reference.unknown")) : null;

const scene = computed(() => (selection.value?.kind === "scene" ? sectionOf(selection.value.id) : undefined));
const way = computed(() => {
  const current = selection.value;
  return current?.kind === "way" ? props.storyline.connections.find((connection) => connection.key === current.key) : undefined;
});
/** The selected scene in full, for what should follow it (the storyline's summaries carry no effects). */
const { campaignId } = useCurrentCampaign();
const sceneDetail = useCampaignQuery(
  campaignId,
  (id) => storylineSectionQuery(id, props.storyline.id, scene.value?.id ?? ""),
  () => !!scene.value,
);
const sceneEffects = computed(() => (scene.value && sceneDetail.data.value?.id === scene.value.id ? sceneDetail.data.value : null));

/** The selected act's band: title, summary, its scenes and the room it was given. */
const act = computed(() => {
  const current = selection.value;
  if (current?.kind !== "act") return undefined;
  const own = current.key === LOOSE_ACT ? null : props.storyline.acts.find((entry) => entry.key === current.key);
  if (current.key !== LOOSE_ACT && !own) return undefined;
  return {
    key: current.key,
    title: own?.title ?? t("storylines.tree.noAct"),
    summary: own?.summary ?? null,
    count: activeSections(props.storyline).filter((section) => actKeyOf(props.storyline, section) === current.key).length,
    room: props.rooms?.get(current.key) ?? { columns: 0, rows: 0 },
  };
});
const roomRows = computed(() => [
  { key: "columns" as const, label: t("storylines.canvas.room.columns") },
  { key: "rows" as const, label: t("storylines.canvas.room.rows") },
]);
function changeRoom(key: "columns" | "rows", by: number): void {
  const current = act.value;
  if (!current) return;
  emit("act-room", current.key, { ...current.room, [key]: Math.max(0, current.room[key] + by) });
}

/** A scene's ways on and in, each with the scene at its other end. */
const wayGroups = computed(() => {
  const id = scene.value?.id;
  const ways = props.storyline.connections;
  const groups = [
    {
      key: "out" as const,
      title: t("storylines.canvas.panel.waysOut"),
      ways: ways.filter((connection) => connection.fromSectionId === id).map((connection) => ({ connection, other: connection.toSectionId })),
    },
    {
      key: "in" as const,
      title: t("storylines.canvas.panel.waysIn"),
      ways: ways.filter((connection) => connection.toSectionId === id).map((connection) => ({ connection, other: connection.fromSectionId })),
    },
  ];
  // An end leads on nowhere: only the ways to it.
  return scene.value?.kind === "END" ? groups.filter((group) => group.key === "in") : groups;
});

const opener = useContentOpener();
/** Opens the storyline an end leads into, where the viewer may (null: plain text). */
const openStoryline = (assetId: string) => {
  const asset = { id: assetId, assetType: "STORYLINE" };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};

/** The active scenes a way may start or end at, by name. */
const sceneOptions = computed(() =>
  props.storyline.sections
    .filter((section) => section.status !== "ARCHIVED" && section.kind !== "SIDE")
    .map((section) => ({ value: section.id, label: section.name }))
    .sort((left, right) => left.label.localeCompare(right.label)),
);

const routeOptions = computed(() => [
  { value: "", label: t("storylines.canvas.panel.noRoute") },
  ...props.storyline.routes.map((route) => ({ value: route.key, label: route.name })),
]);

function toggleOutcome(current: Way, key: string, on: boolean): void {
  const keys = on ? [...current.outcomeKeys, key] : current.outcomeKeys.filter((entry) => entry !== key);
  // Kept in the scene's order, so the draft compares equal when ticked back.
  const order = (sectionOf(current.fromSectionId)?.outcomes ?? []).map((outcome) => outcome.key);
  emit("change-way", current.key, { outcomeKeys: order.filter((entry) => keys.includes(entry)) });
}

function kindLabel(section: StorylineSectionSummary): string {
  // i18n-dynamic: storylines.endKinds.*
  if (section.kind === "END" && section.endKind) return t(`storylines.endKinds.${section.endKind}`);
  // i18n-dynamic: storylines.kinds.*
  return t(`storylines.kinds.${section.kind}`);
}
</script>

<template>
  <aside
    class="flex flex-col gap-4 rounded-card border border-line bg-parchment-card p-4"
    :aria-label="t('storylines.canvas.panel.title')"
  >
    <p
      v-if="!scene && !way && !act"
      class="text-sm text-ink-3"
    >
      {{ t("storylines.canvas.panel.empty") }}
    </p>

    <template v-else-if="act">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <Badge
            tone="neutral"
            icon="orig-buch-oben"
          >
            {{ t("storylines.canvas.panel.act") }}
          </Badge>
          <h2 class="mt-1 font-heading text-xl text-heading">
            {{ act.title }}
          </h2>
          <p class="text-sm text-ink-3">
            {{ t("storylines.contents.scenes", act.count, { count: act.count }) }}
          </p>
        </div>
        <CloseButton
          :label="t('storylines.canvas.panel.close')"
          @click="selection = null"
        />
      </div>
      <p
        v-if="act.summary"
        class="text-sm"
      >
        {{ act.summary }}
      </p>
      <BaseButton
        v-if="editable"
        variant="secondary"
        icon="aktion-hinzufuegen"
        class="self-start"
        @click="emit('add-scene', act.key === LOOSE_ACT ? null : act.key)"
      >
        {{ t("storylines.canvas.addSceneHere") }}
      </BaseButton>
      <section
        v-if="editable"
        class="flex flex-col gap-2"
      >
        <h3 class="font-heading text-base text-heading">
          {{ t("storylines.canvas.room.title") }}
        </h3>
        <p class="text-sm text-ink-3">
          {{ t("storylines.canvas.room.hint") }}
        </p>
        <div
          v-for="row in roomRows"
          :key="row.key"
          class="flex items-center gap-2"
        >
          <span class="grow text-sm">{{ row.label }}</span>
          <IconButton
            icon="ui-minus"
            size="sm"
            variant="secondary"
            :label="t('storylines.canvas.room.less', { what: row.label })"
            :disabled="act.room[row.key] === 0"
            @click="changeRoom(row.key, -1)"
          />
          <span
            class="num w-8 text-center"
            aria-live="polite"
          >{{ act.room[row.key] }}</span>
          <IconButton
            icon="ui-plus"
            size="sm"
            variant="secondary"
            :label="t('storylines.canvas.room.more', { what: row.label })"
            :disabled="act.room[row.key] >= MAX_ACT_ROOM"
            @click="changeRoom(row.key, 1)"
          />
        </div>
        <BaseButton
          v-if="act.room.columns > 0 || act.room.rows > 0"
          variant="ghost"
          icon="ui-refresh"
          @click="emit('act-room', act.key, { columns: 0, rows: 0 })"
        >
          {{ t("storylines.canvas.room.reset") }}
        </BaseButton>
      </section>
    </template>

    <template v-else-if="scene">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <Badge
            :tone="sectionLookOf(scene).tone"
            :icon="sectionLookOf(scene).icon"
          >
            {{ kindLabel(scene) }}
          </Badge>
          <h2 class="mt-1 font-heading text-xl text-heading">
            {{ scene.name }}
          </h2>
        </div>
        <CloseButton
          :label="t('storylines.canvas.panel.close')"
          @click="selection = null"
        />
      </div>
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt class="text-ink-3">
          {{ t("storylines.canvas.panel.act") }}
        </dt>
        <dd>{{ actTitle(scene.actKey) }}</dd>
        <template v-if="referenceName(scene.locationAssetId)">
          <dt class="text-ink-3">
            {{ t("storylines.canvas.panel.place") }}
          </dt>
          <dd>{{ referenceName(scene.locationAssetId) }}</dd>
        </template>
        <template v-if="scene.kind === 'END' && referenceName(scene.nextStorylineAssetId)">
          <dt class="text-ink-3">
            {{ t("storylines.canvas.panel.next") }}
          </dt>
          <dd>
            <ReferenceName
              :name="referenceName(scene.nextStorylineAssetId)!"
              :open="openStoryline(scene.nextStorylineAssetId!)"
            />
          </dd>
        </template>
        <template v-if="scene.outcomes.length > 0">
          <dt class="text-ink-3">
            {{ t("storylines.canvas.panel.outcomes") }}
          </dt>
          <dd>{{ scene.outcomes.map((outcome) => outcome.label).join(" · ") }}</dd>
        </template>
      </dl>
      <p
        v-if="scene.kind === 'SIDE'"
        class="meta"
      >
        {{ t("storylines.canvas.panel.sideNoWays") }}
      </p>
      <section
        v-for="group in scene.kind === 'SIDE' ? [] : wayGroups"
        :key="group.key"
        class="flex flex-col gap-1.5"
      >
        <h3 class="label">
          {{ group.title }}
        </h3>
        <p
          v-if="group.ways.length === 0"
          class="text-sm text-ink-3"
        >
          {{ t("storylines.canvas.panel.none") }}
        </p>
        <button
          v-for="{ connection: entry, other } in group.ways"
          :key="entry.key"
          type="button"
          class="flex flex-col items-start gap-0.5 rounded-control border border-line px-2.5 py-1.5 text-left hover:bg-parchment-sunk"
          @click="selection = { kind: 'way', key: entry.key }"
        >
          <span class="flex items-center gap-1.5 font-semibold text-heading">
            <span
              v-if="routeOf(entry.routeKey)"
              class="size-2.5 shrink-0 rounded-full"
              :class="ROUTE_COLOR_DOT[routeOf(entry.routeKey)!.color]"
              aria-hidden="true"
            />
            <Icon
              :name="group.key === 'out' ? 'aktion-weiter' : 'aktion-zurueck'"
              :size="16"
            />
            {{ nameOf(other) }}
          </span>
          <span
            v-if="entry.outcomeKeys.length > 0"
            class="text-sm text-ink-2"
          >{{ outcomeLabels(entry.fromSectionId, entry.outcomeKeys).join(" · ") }}</span>
          <span
            v-if="entry.condition"
            class="flex items-start gap-1 text-sm text-earth"
          >
            <Icon
              name="aktion-gesperrt"
              :size="16"
              class="shrink-0"
            />
            {{ conditionText.short(entry.condition) }}
          </span>
        </button>
      </section>
      <section
        v-if="sceneEffects?.effects.length"
        class="flex flex-col gap-1.5"
      >
        <h3 class="label">
          {{ t("storylines.effects.label") }}
        </h3>
        <SectionEffects
          :effects="sceneEffects.effects"
          :outcomes="sceneEffects.outcomes"
          :names="{ references: sceneEffects.references, flags }"
          :end="sceneEffects.kind === 'END'"
          class="text-sm"
        />
      </section>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          variant="secondary"
          icon="aktion-ansehen"
          @click="emit('open', scene)"
        >
          {{ t("storylines.actions.view") }}
        </BaseButton>
        <template v-if="editable">
          <BaseButton
            variant="secondary"
            icon="aktion-bearbeiten"
            @click="emit('edit-scene', scene)"
          >
            {{ t("storylines.actions.edit") }}
          </BaseButton>
          <BaseButton
            variant="secondary"
            icon="aktion-verschieben"
            @click="emit('start-taps', { kind: 'move', id: scene.id })"
          >
            {{ t("storylines.canvas.taps.move") }}
          </BaseButton>
          <BaseButton
            v-if="scene.kind !== 'END' && scene.kind !== 'SIDE'"
            variant="secondary"
            icon="aktion-hinzufuegen"
            @click="emit('start-taps', { kind: 'way', id: scene.id })"
          >
            {{ t("storylines.canvas.taps.way") }}
          </BaseButton>
        </template>
      </div>
    </template>

    <template v-else-if="way">
      <div class="flex items-start gap-2">
        <h2 class="min-w-0 flex-1 font-heading text-xl text-heading">
          {{ t("storylines.canvas.panel.way") }}
        </h2>
        <CloseButton
          :label="t('storylines.canvas.panel.close')"
          @click="selection = null"
        />
      </div>
      <div class="flex flex-col gap-1">
        <button
          v-for="end in [
            { key: 'from', label: t('storylines.canvas.panel.from'), id: way.fromSectionId },
            { key: 'to', label: t('storylines.canvas.panel.to'), id: way.toSectionId },
          ]"
          :key="end.key"
          type="button"
          class="flex items-baseline gap-2 rounded-control px-1 py-0.5 text-left hover:bg-parchment-sunk"
          @click="selection = { kind: 'scene', id: end.id }"
        >
          <span class="w-10 shrink-0 text-sm text-ink-3">{{ end.label }}</span>
          <span class="font-semibold text-heading">{{ nameOf(end.id) }}</span>
        </button>
      </div>
      <div
        v-if="editable"
        class="flex flex-col gap-3"
      >
        <FormField
          v-for="end in (['from', 'to'] as const)"
          :key="end"
          v-slot="f"
          :label="end === 'from' ? t('storylines.canvas.panel.changeFrom') : t('storylines.canvas.panel.changeTo')"
        >
          <SelectInput
            :id="f.id"
            :model-value="end === 'from' ? way.fromSectionId : way.toSectionId"
            :options="sceneOptions"
            @update:model-value="
              emit('reconnect', way.key, end === 'from' ? String($event) : way.fromSectionId, end === 'to' ? String($event) : way.toSectionId)
            "
          />
        </FormField>
        <FormField
          v-if="(sectionOf(way.fromSectionId)?.outcomes ?? []).length > 0"
          :label="t('storylines.canvas.panel.outcomes')"
          :hint="t('storylines.editor.atOutcomesHint')"
        >
          <div class="flex flex-col">
            <CheckBox
              v-for="outcome in sectionOf(way.fromSectionId)?.outcomes ?? []"
              :key="outcome.key"
              :model-value="way.outcomeKeys.includes(outcome.key)"
              :label="outcome.label"
              @update:model-value="toggleOutcome(way, outcome.key, !!$event)"
            />
          </div>
        </FormField>
        <FormField
          v-if="storyline.routes.length > 0"
          v-slot="f"
          :label="t('storylines.canvas.panel.route')"
        >
          <SelectInput
            :id="f.id"
            :model-value="way.routeKey ?? ''"
            :options="routeOptions"
            @update:model-value="emit('change-way', way.key, { routeKey: String($event ?? '') || null })"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('storylines.canvas.panel.note')"
          :counter="`${(way.note ?? '').length}/${LIMITS.connectionNote}`"
          :error="(way.note ?? '').length > LIMITS.connectionNote ? t('storylines.editor.errors.tooLong', { max: LIMITS.connectionNote }) : undefined"
        >
          <TextArea
            :id="f.id"
            :model-value="way.note ?? ''"
            :rows="2"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            @update:model-value="emit('change-way', way.key, { note: ($event ?? '') || null })"
          />
        </FormField>
      </div>
      <dl
        v-else
        class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm"
      >
        <dt class="text-ink-3">
          {{ t("storylines.canvas.panel.outcomes") }}
        </dt>
        <dd>
          {{
            way.outcomeKeys.length > 0
              ? outcomeLabels(way.fromSectionId, way.outcomeKeys).join(" · ")
              : t("storylines.canvas.panel.everyOutcome")
          }}
        </dd>
        <dt class="text-ink-3">
          {{ t("storylines.canvas.panel.route") }}
        </dt>
        <dd class="flex items-center gap-1.5">
          <template v-if="routeOf(way.routeKey)">
            <span
              class="size-2.5 shrink-0 rounded-full"
              :class="ROUTE_COLOR_DOT[routeOf(way.routeKey)!.color]"
              aria-hidden="true"
            />
            {{ routeOf(way.routeKey)!.name }}
          </template>
          <template v-else>
            {{ t("storylines.canvas.panel.noRoute") }}
          </template>
        </dd>
      </dl>
      <section class="flex flex-col gap-2">
        <h3 class="label">
          {{ t("storylines.conditions.label") }}
        </h3>
        <div
          v-if="way.condition"
          class="rounded-control border border-earth/50 bg-parchment p-3"
        >
          <ConditionTree
            :condition="way.condition"
            :names="names"
          />
        </div>
        <p
          v-else
          class="text-sm text-ink-3"
        >
          {{ t("storylines.canvas.panel.noCondition") }}
        </p>
        <BaseButton
          v-if="editable"
          :icon="way.condition ? 'aktion-bearbeiten' : 'aktion-hinzufuegen'"
          size="sm"
          class="self-start"
          @click="emit('edit-condition', way.key)"
        >
          {{ way.condition ? t("storylines.conditionEditor.edit") : t("storylines.conditionEditor.add") }}
        </BaseButton>
      </section>
      <section
        v-if="way.note && !editable"
        class="flex flex-col gap-1"
      >
        <h3 class="label">
          {{ t("storylines.canvas.panel.note") }}
        </h3>
        <p class="text-sm whitespace-pre-line text-ink-2">
          {{ way.note }}
        </p>
      </section>
      <BaseButton
        v-if="editable"
        variant="ghost"
        icon="aktion-loeschen"
        @click="emit('remove-way', way.key)"
      >
        {{ t("storylines.canvas.panel.removeWay") }}
      </BaseButton>
    </template>
  </aside>
</template>

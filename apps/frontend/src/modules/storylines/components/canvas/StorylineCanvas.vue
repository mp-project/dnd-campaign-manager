<script setup lang="ts">
/**
 * The canvas of a storyline (Vue Flow): scenes as cards on a surface to pan and zoom, the acts as
 * bands behind them, the ways as curves in their route's colour.
 *
 * - `BOARD`: the whole storyline, acts as columns from left to right.
 * - `FOCUS`: one act (`actKey`) with more room; the scenes of other acts a way leads from or to lie
 *   dimmed beside it and can't be moved.
 *
 * Scenes nobody placed lie where `canvasLayout` puts them. With `movable`, scenes are dragged (or
 * moved with the arrow keys once selected); every finished move is reported through `move` with the
 * scenes' new places, which the page keeps as a draft until it is saved or discarded (`moved` marks
 * those scenes). Selecting a scene brings its ways forward; a way can be selected too (`selection`,
 * shared with the page's side panel). Ways with a condition are dashed and say it in words.
 * While a scene is being dragged, newer data waits, so nothing jumps under the pointer.
 */
import "@vue-flow/core/dist/style.css";
import "@vue-flow/minimap/dist/style.css";

import { type Connection, type EdgeUpdateEvent, type Node, type NodeChange, type NodeDragEvent, useVueFlow, VueFlow } from "@vue-flow/core";
import { MiniMap } from "@vue-flow/minimap";
import { useQueries } from "@tanstack/vue-query";
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from "vue";

import ZoomBar from "@/components/canvas/ZoomBar.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useReducedMotion } from "@/core/motion/reducedMotion";

import type { CampaignFlag } from "@/modules/campaign-state/api";
import { assetCoversQuery } from "@/modules/media/queries";

import type { Storyline, StorylineSectionSummary } from "../../api";
import {
  type ActBand,
  type ActRoom,
  type ActRooms,
  boardLayout,
  type CanvasLayout,
  type CanvasSelection,
  type CanvasView,
  focusLayout,
  LOOSE_ACT,
  type Point,
  shownConnections,
  actKeyOf,
  landingAmong,
  SCENE_CARD,
  stepOf,
} from "../../canvasLayout";
import {
  arrangeAmong,
  bandAt,
  type CanvasTaps,
  type DropTarget,
  dropTargets,
  gapAt,
  type Guides,
  insertAt,
  type Placement,
  sceneAt,
  sideOn,
  snapOf,
} from "../../canvasArrange";
import { createNodeMotion, differs, type NodePlace } from "../../canvasMotion";
import { useConditionText } from "../../conditions";
import ActBandNode, { type ActBandData } from "./ActBandNode.vue";
import DropTargetNode, { type DropTargetData } from "./DropTargetNode.vue";
import SceneNode, { type SceneNodeData } from "./SceneNode.vue";
import WayEdge, { type WayEdgeData } from "./WayEdge.vue";

const props = defineProps<{
  storyline: Storyline;
  view: CanvasView;
  /** The act the focus shows. */
  actKey?: string;
  movable: boolean;
  /** Scenes moved but not saved yet, marked on the canvas. */
  moved?: ReadonlySet<string>;
  /** The campaign's story flags, to name them in conditions. */
  flags?: readonly Pick<CampaignFlag, "id" | "name">[];
  /** Ways may be drawn and moved (reported through `connect` and `reconnect`). */
  editable?: boolean;
  /** Ways the draft adds or changes, marked on the canvas. */
  changedWays?: ReadonlySet<string>;
  /** Acts the draft moves scenes into (band keys, `LOOSE_ACT` for none), lit until saved. */
  changedActs?: ReadonlySet<string>;
  /** Moving a scene or drawing a way by tapping targets (phones, keyboard). */
  taps?: CanvasTaps | null;
  /** Extra room acts were given by hand (pulled at a selected band where `movable`). */
  rooms?: ActRooms;
  /** Scenes land on the places of their act's grid only (else where they are let go, while free). */
  grid?: boolean;
}>();
/** The selected scene or way. */
const selection = defineModel<CanvasSelection>("selection", { default: null });
const emit = defineEmits<{
  open: [section: StorylineSectionSummary];
  move: [positions: { sectionId: string; x: number; y: number }[]];
  /** A new way was drawn from a scene's "+" to another scene. */
  connect: [from: string, to: string];
  /** A way's end (or start) was pulled to another scene. */
  reconnect: [key: string, from: string, to: string];
  /** A scene was let go over another act's band (board only); null: into no act. */
  "change-act": [sectionId: string, actKey: string | null];
  /** Tapping ended: done or given up. */
  "taps-done": [];
  /** A selected act's band was pulled to another size. */
  "act-room": [actKey: string, room: ActRoom];
}>();

/** The route colours, as the API names them; each has its stroke and arrow in the styles below. */
const ROUTE_COLORS = ["BURGUNDY", "BLUE", "GREEN", "GOLD", "VIOLET", "SAND", "ROSE", "TEAL", "NONE"] as const;
/** How long moves are collected (arrow keys send one change per press) before they are reported. */
const MOVE_SETTLE_MS = 350;

const { t } = useAppI18n();
const { campaignId } = useCurrentCampaign();

/** The scenes' pictures, one request per hundred scenes (the route's limit). */
const COVER_BATCH = 100;
const coverPages = useQueries({
  queries: computed(() => {
    const id = campaignId.value;
    const ids = props.storyline.sections.map((section) => section.assetId);
    if (!id) return [];
    return Array.from({ length: Math.ceil(ids.length / COVER_BATCH) }, (_, page) =>
      assetCoversQuery(id, ids.slice(page * COVER_BATCH, (page + 1) * COVER_BATCH)),
    );
  }),
});
function coverOf(section: StorylineSectionSummary): SceneNodeData["cover"] {
  const id = campaignId.value;
  for (const page of coverPages.value) {
    const cover = page.data?.get(section.assetId);
    if (cover && id) return { campaignId: id, mediaId: cover.mediaId, crop: cover.crop, alt: cover.altText ?? "" };
  }
  return null;
}

/** The route of a scene's head line: the one every way into it belongs to. */
const routeInto = computed(() => {
  const routes = new Map(props.storyline.routes.map((route) => [route.key, route]));
  const keys = new Map<string, Set<string | null>>();
  for (const connection of props.storyline.connections) {
    const into = keys.get(connection.toSectionId) ?? new Set();
    into.add(connection.routeKey ?? null);
    keys.set(connection.toSectionId, into);
  }
  const result = new Map<string, { name: string; color: string }>();
  for (const [sectionId, into] of keys) {
    const [only] = [...into];
    const route = into.size === 1 && only ? routes.get(only) : undefined;
    if (route) result.set(sectionId, { name: route.name, color: route.color });
  }
  return result;
});
const flowId = `storyline-canvas-${useId()}`;
const { viewport, zoomTo, fitView, onPaneReady, updateNode, setCenter, setViewport, dimensions } = useVueFlow(flowId);

/** The layout of the canvas; while targets are tapped every act has room for them. */
const layoutFor = (storyline: Storyline, hold?: ReadonlyMap<string, readonly Point[]>) =>
  props.view === "FOCUS" && props.actKey
    ? focusLayout(storyline, props.actKey, { hold, withRoom: !hold && !!props.taps, rooms: props.rooms })
    : boardLayout(storyline, { hold, withRoom: !hold && !!props.taps, rooms: props.rooms });
const layout = computed(() => layoutFor(props.storyline));

const selectedId = computed(() => (selection.value?.kind === "scene" ? selection.value.id : null));
const selectedWay = computed(() => (selection.value?.kind === "way" ? selection.value.key : null));
const selectedAct = computed(() => (selection.value?.kind === "act" ? selection.value.key : null));
const conditionText = useConditionText(() => ({
  sections: props.storyline.sections,
  references: props.storyline.references,
  flags: props.flags ?? [],
}));
const connections = computed(() => shownConnections(props.storyline, layout.value));
/** The scenes at the other end of the selected scene's ways. */
const related = computed(() => {
  const way = selectedWay.value ? connections.value.find((connection) => connection.key === selectedWay.value) : undefined;
  if (way) return new Set([way.fromSectionId, way.toSectionId]);
  const id = selectedId.value;
  if (!id) return new Set<string>();
  return new Set(
    connections.value.flatMap((connection) =>
      connection.fromSectionId === id ? [connection.toSectionId] : connection.toSectionId === id ? [connection.fromSectionId] : [],
    ),
  );
});

const names = computed(() => new Map(props.storyline.references.map((reference) => [reference.assetId, reference.name])));
const actTitles = computed(() => new Map(props.storyline.acts.map((act) => [act.key, act.title])));
/** The act (band key) a scene belongs to. */
const actOf = (sectionId: string, storyline: Storyline = props.storyline) => {
  const section = storyline.sections.find((entry) => entry.id === sectionId);
  return section ? actKeyOf(storyline, section) : LOOSE_ACT;
};
const degree = computed(() => {
  const ways = new Map<string, { in: number; out: number }>();
  for (const connection of props.storyline.connections) {
    const from = ways.get(connection.fromSectionId) ?? { in: 0, out: 0 };
    const to = ways.get(connection.toSectionId) ?? { in: 0, out: 0 };
    ways.set(connection.fromSectionId, { ...from, out: from.out + 1 });
    ways.set(connection.toSectionId, { ...to, in: to.in + 1 });
  }
  return ways;
});

const bandNode = (band: ActBand, index: number, from: CanvasLayout = layout.value, storyline: Storyline = props.storyline): Node<ActBandData> => ({
  id: `act:${band.key}`,
  type: "act",
  position: band.position,
  draggable: false,
  selectable: false,
  focusable: false,
  connectable: false,
  zIndex: -1,
  data: {
    band,
    current: props.view === "FOCUS" || band.key === props.actKey,
    index,
    count: from.scenes.filter((scene) => !scene.neighbour && actKeyOf(storyline, scene.section) === band.key).length,
    selected: band.key === selectedAct.value,
    room: props.rooms?.get(band.key),
    step: stepOf(props.view),
    resize: props.movable ? (room: ActRoom) => emit("act-room", band.key, room) : undefined,
  },
});

const flowNodes = computed<Node[]>(() => [
  ...layout.value.bands.map((band, index) => bandNode(band, index)),
  ...layout.value.scenes.map(({ section, position, neighbour }): Node<SceneNodeData> => ({
    id: section.id,
    type: "scene",
    position,
    draggable: props.movable && !neighbour,
    connectable: false,
    data: {
      section,
      neighbour,
      actTitle: neighbour && section.actKey ? (actTitles.value.get(section.actKey) ?? null) : null,
      locationName: section.locationAssetId ? (names.value.get(section.locationAssetId) ?? null) : null,
      nextName: section.kind === "END" && section.nextStorylineAssetId ? (names.value.get(section.nextStorylineAssetId) ?? null) : null,
      waysIn: degree.value.get(section.id)?.in ?? 0,
      waysOut: degree.value.get(section.id)?.out ?? 0,
      related: related.value.has(section.id),
      moved: props.moved?.has(section.id) ?? false,
      editable: !!props.editable && section.kind !== "END",
      droppable: !!props.editable,
      tapHint: !props.taps || neighbour ? null : props.taps.id === section.id ? "self" : props.taps.kind === "way" ? (section.kind === "SIDE" ? null : "connect") : "insert",
      route: routeInto.value.get(section.id) ?? null,
      cover: coverOf(section),
    },
  })),
  // While a scene is moved by tapping: the free places it can be put on.
  ...(props.taps?.kind === "move" ? dropTargets(layout.value, props.view, props.taps.id, (sectionId) => actOf(sectionId)) : []).map(
    (target): Node<DropTargetData> => ({
      id: `target:${target.key}`,
      type: "target",
      position: target.place,
      draggable: false,
      selectable: false,
      connectable: false,
      data: { target, choose: () => tapTarget(target) },
    }),
  ),
]);

const flowEdges = computed(() => {
  const routes = new Map(props.storyline.routes.map((route) => [route.key, route]));
  const sections = new Map(props.storyline.sections.map((section) => [section.id, section]));
  return connections.value.map((connection) => {
    const route = connection.routeKey ? routes.get(connection.routeKey) : undefined;
    const outcomes = sections.get(connection.fromSectionId)?.outcomes ?? [];
    const touches =
      selectedWay.value === connection.key ||
      (selectedId.value !== null && (connection.fromSectionId === selectedId.value || connection.toSectionId === selectedId.value));
    const data: WayEdgeData = {
      routeColor: route?.color ?? null,
      routeName: route?.name ?? null,
      outcomes: connection.outcomeKeys.map((key) => outcomes.find((outcome) => outcome.key === key)?.label ?? key),
      condition: connection.condition ? conditionText.short(connection.condition) : null,
      emphasis: selection.value === null ? "normal" : touches ? "strong" : "faint",
    };
    const classes = [selectedWay.value === connection.key && "way-selected", props.changedWays?.has(connection.key) && "way-changed"].filter(Boolean);
    return {
      id: `way:${connection.key}`,
      type: "way",
      source: connection.fromSectionId,
      target: connection.toSectionId,
      data,
      class: classes.join(" "),
      updatable: !!props.editable,
      zIndex: touches ? 1 : 0,
    };
  });
});

/** What Vue Flow shows: held while a scene is dragged, so newer data never moves it under the pointer. */
const shownNodes = shallowRef<Node[]>(flowNodes.value);
const dragging = ref(false);

/** Every change of places glides (`canvasMotion.ts`): bands with their size, scenes with their ways. */
const reduced = useReducedMotion();
const isBand = (id: string) => id.startsWith("act:");
const motion = createNodeMotion((id, place) => {
  if (!isBand(id)) {
    updateNode(id, { position: { x: place.x, y: place.y } });
    return;
  }
  updateNode<ActBandData>(id, (node) => ({
    position: { x: place.x, y: place.y },
    data: { ...node.data, band: { ...node.data.band, width: place.width ?? node.data.band.width, height: place.height ?? node.data.band.height } },
  }));
}, () => reduced.value);
onBeforeUnmount(() => motion.stop());

const placeOfNode = (node: Node): NodePlace => {
  const band = isBand(node.id) ? (node.data as ActBandData).band : null;
  return band ? { ...node.position, width: band.width, height: band.height } : { ...node.position };
};
/** A node as it is shown now (mid-glide too), so handing Vue Flow new nodes never jumps them first. */
function asShown(node: Node, target: NodePlace): Node {
  const at = motion.placeOf(node.id);
  if (!at || !differs(at, target)) return node;
  const moved = { ...node, position: { x: at.x, y: at.y } };
  if (!isBand(node.id)) return moved;
  const data = node.data as ActBandData;
  return { ...moved, data: { ...data, band: { ...data.band, width: at.width ?? data.band.width, height: at.height ?? data.band.height } } };
}
/**
 * Shows `nodes`: each where it is now, then gliding to its new place. With reduced motion they are
 * handed over at their places (Vue Flow takes a new list after a move made at once, so it would
 * undo it).
 */
function show(nodes: Node[]): void {
  const targets = new Map(nodes.map((node) => [node.id, placeOfNode(node)]));
  if (reduced.value) {
    motion.settle(targets);
    shownNodes.value = nodes;
    return;
  }
  shownNodes.value = nodes.map((node) => asShown(node, targets.get(node.id)!));
  void nextTick(() => motion.glide(targets));
}
watch(flowNodes, (nodes) => {
  if (!dragging.value) show(nodes);
});

const pending = new Map<string, Point>();
let settle: ReturnType<typeof setTimeout> | undefined;
const movableIds = computed(() => new Set(layout.value.scenes.filter((scene) => !scene.neighbour).map((scene) => scene.section.id)));

/** Where a moved scene goes (`placement`, in its act's own room), and the act it comes from. */
type Drop = { own: string; placement: Placement };
/** The other act a dragged scene would join (board only): lit while the pointer is over it. */
const overBand = ref<string | null>(null);
const drops = new Map<string, Drop>();
/** Where the pointer held each dragged scene (pointer minus the card's corner), from the drag's start. */
const grips = new Map<string, Point>();
/** Lines the dragged card lines up with (world coordinates). */
const guides = ref<Guides>({ x: [], y: [] });
/** How close (on screen) a card must come to snap to its neighbours. */
const SNAP_PX = 10;
/** How much nearer (on screen) another act must be before a dragged scene goes there. */
const SWITCH_PX = 48;

const root = ref<HTMLElement | null>(null);
/** How far an act lies shifted right in a layout (its places are stored without it). */
const shiftIn = (from: CanvasLayout, key: string) => from.bands.find((band) => band.key === key)?.shift ?? 0;

function worldOf(event: MouseEvent | TouchEvent): Point | null {
  const touch = "touches" in event ? (event.touches[0] ?? event.changedTouches[0]) : event;
  const box = root.value?.getBoundingClientRect();
  if (!touch || !box) return null;
  const { x, y, zoom } = viewport.value;
  return { x: (touch.clientX - box.left - x) / zoom, y: (touch.clientY - box.top - y) / zoom };
}

/**
 * What a drag is judged on, fixed when it begins: the layout without the dragged scene, its old place
 * still held in its act (so nothing shrinks or moves before it is let go), the old place in the act's
 * own room, and the act the scene goes to so far.
 */
type DragBase = { id: string; own: string; old: Point; hold: Map<string, Point[]>; without: CanvasLayout; target: string };
let base: DragBase | null = null;

function baseFor(id: string): DragBase {
  if (base?.id === id) return base;
  const own = actOf(id);
  const at = layout.value.scenes.find((scene) => scene.section.id === id)?.position ?? { x: 0, y: 0 };
  const old = { x: at.x - shiftIn(layout.value, own), y: at.y };
  const hold = new Map([[own, [old]]]);
  const without = layoutFor({ ...props.storyline, sections: props.storyline.sections.filter((entry) => entry.id !== id) }, hold);
  base = { id, own, old, hold, without, target: own };
  return base;
}

/**
 * Escape while a scene is dragged cancels the move: the canvas shows everything as it was, and when
 * the scene is let go nothing is reported; it glides back to its place.
 */
const cancelled = ref(false);
function cancelOnEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape" || !live.value || !base) return;
  event.preventDefault();
  event.stopPropagation();
  cancelled.value = true;
  overBand.value = null;
  guides.value = { x: [], y: [] };
  live.value = { ...live.value, drop: { own: base.own, placement: { target: base.own, place: base.old, shifted: new Map() } } };
}
onBeforeUnmount(() => window.removeEventListener("keydown", cancelOnEscape, true));

function onNodeDragStart({ event, node }: NodeDragEvent): void {
  const pointer = worldOf(event);
  if (pointer) grips.set(node.id, { x: pointer.x - node.position.x, y: pointer.y - node.position.y });
  baseFor(node.id);
  cancelled.value = false;
  window.addEventListener("keydown", cancelOnEscape, true);
}

/** The scenes of an act as laid out without `exceptId`, for putting a scene among them. */
const sceneList = (from: CanvasLayout, act: string, exceptId: string) =>
  from.scenes
    .filter((scene) => !scene.neighbour && scene.section.id !== exceptId && actKeyOf(props.storyline, scene.section) === act)
    .map((scene) => ({ id: scene.section.id, position: scene.position, side: scene.section.kind === "SIDE" }));
/** Whether a scene of the storyline is a side scene (they arrange among themselves). */
const isSide = (sectionId: string) => props.storyline.sections.find((section) => section.id === sectionId)?.kind === "SIDE";

/**
 * Where a scene dragged with its card at `card` goes: the act nearest to the pointer; onto a scene
 * under the pointer it is inserted there (the row moves on), else it lies where it was let go,
 * snapped to its neighbours, at most one place beyond the act's scenes. Judged on the drag's fixed
 * layout; the places are given in the act's own room, so the preview is what letting go stores.
 */
function dropOf(id: string, card: Point): Drop {
  const drag = baseFor(id);
  const zoom = viewport.value.zoom || 1;
  const grip = grips.get(id) ?? { x: SCENE_CARD.width / 2, y: SCENE_CARD.height / 2 };
  const pointer = { x: card.x + grip.x, y: card.y + grip.y };
  const target = props.view === "BOARD" ? bandAt(drag.without.bands, pointer, drag.target, SWITCH_PX / zoom) : drag.own;
  drag.target = target;
  const shift = shiftIn(drag.without, target);
  const local = (point: Point) => ({ x: Math.round(point.x - shift), y: Math.round(point.y) });
  const { group, others, taken } = arrangeAmong(sceneList(drag.without, target, id), isSide(id), props.view);
  const on = sceneAt(group, pointer);
  const hit = on ? { at: on, side: sideOn(on, pointer) } : gapAt(group, pointer, props.view);
  if (hit) {
    guides.value = { x: [], y: [] };
    const inserted = insertAt(group, hit.at, props.view, target, hit.side, others);
    return {
      own: drag.own,
      placement: { target, place: local(inserted.place), shifted: new Map([...inserted.shifted].map(([sectionId, point]) => [sectionId, local(point)])) },
    };
  }
  const band = drag.without.bands.find((entry) => entry.key === target);
  if (props.grid) {
    guides.value = { x: [], y: [] };
    const landed = band ? landingAmong(band, taken, card, props.view, true) : card;
    return { own: drag.own, placement: { target, place: local(landed), shifted: new Map() } };
  }
  const snap = snapOf(card, group.map((scene) => scene.position), props.view, SNAP_PX / zoom);
  const landed = band ? landingAmong(band, taken, snap.point, props.view) : snap.point;
  guides.value = landed.x === snap.point.x && landed.y === snap.point.y ? snap.guides : { x: [], y: [] };
  return { own: drag.own, placement: { target, place: local(landed), shifted: new Map() } };
}

const ARROWS: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

/**
 * On the grid an arrow key moves the focused scene by a whole place of its act (Vue Flow's own
 * steps of a few pixels would never reach the next place), to the nearest free one that way.
 */
function onGridKey(event: KeyboardEvent): void {
  const direction = ARROWS[event.key];
  if (!direction || !props.grid || !props.movable || dragging.value || event.altKey || event.metaKey || event.ctrlKey) return;
  const id = (event.target as HTMLElement | null)?.closest<HTMLElement>(".vue-flow__node")?.dataset.id;
  const scene = id ? layout.value.scenes.find((entry) => entry.section.id === id && !entry.neighbour) : undefined;
  if (!id || !scene) return;
  event.preventDefault();
  event.stopPropagation();
  const own = actOf(id);
  const band = layout.value.bands.find((entry) => entry.key === own);
  if (!band) return;
  const step = stepOf(props.view);
  const card = { x: scene.position.x + direction.x * step.x, y: scene.position.y + direction.y * step.y };
  const landed = landingAmong(band, arrangeAmong(sceneList(layout.value, own, id), isSide(id), props.view).taken, card, props.view, true);
  if (landed.x === scene.position.x && landed.y === scene.position.y) return;
  const shift = shiftIn(layout.value, own);
  apply(id, own, { target: own, place: { x: Math.round(landed.x - shift), y: Math.round(landed.y) }, shifted: new Map() });
}

/** The storyline as a placement would leave it: the scene in its act at its place, the row moved on. */
function withPlacement(id: string, placement: Placement): Storyline {
  const moved = new Map([[id, placement.place], ...placement.shifted]);
  return {
    ...props.storyline,
    sections: props.storyline.sections.map((entry) => (entry.id === id ? { ...entry, actKey: placement.target === LOOSE_ACT ? null : placement.target } : entry)),
    positions: {
      ...props.storyline.positions,
      [props.view]: [
        ...props.storyline.positions[props.view].filter((position) => !moved.has(position.sectionId)),
        ...[...moved].map(([sectionId, point]) => ({ sectionId, x: point.x, y: point.y })),
      ],
    },
  };
}

/** Reports a placement: the moved scenes' places in their act's own room, and an act change. */
/** A placement in shown places (shifts of acts included) as places in the act's own room, as stored. */
function unshifted(placement: Placement, from: CanvasLayout = layout.value): Placement {
  const shift = shiftIn(from, placement.target);
  const local = (point: Point) => ({ x: Math.round(point.x - shift), y: Math.round(point.y) });
  return { target: placement.target, place: local(placement.place), shifted: new Map([...placement.shifted].map(([sectionId, point]) => [sectionId, local(point)])) };
}

function apply(id: string, own: string, placement: Placement): void {
  const moved = [[id, placement.place] as const, ...placement.shifted].map(([sectionId, point]) => ({ sectionId, x: Math.round(point.x), y: Math.round(point.y) }));
  emit("move", moved);
  if (placement.target !== own) emit("change-act", id, placement.target === LOOSE_ACT ? null : placement.target);
}

/**
 * While a scene is dragged the canvas shows what letting it go gives: the act it goes to grows around
 * the place it will land (the acts after it move along), the scenes of a row it is inserted into move
 * on, and its place is outlined where it differs from the card under the pointer. Its old place stays
 * held, so its own act keeps its size until it is let go. Vue Flow keeps the dragged scene itself;
 * everything else is moved in place (`updateNode`), so the drag isn't disturbed.
 */
const live = shallowRef<{ id: string; card: Point; drop: Drop } | null>(null);
const preview = computed(() => {
  const moving = live.value;
  if (!moving || !base) return null;
  const storyline = withPlacement(moving.id, moving.drop.placement);
  const next = layoutFor(storyline, base.hold);
  const { target, place } = moving.drop.placement;
  const landed = { x: place.x + shiftIn(next, target), y: place.y };
  // The old place shows while the scene lands anywhere else, and after Escape, where it goes back.
  const home = target === base.own && Math.abs(place.x - base.old.x) < 1 && Math.abs(place.y - base.old.y) < 1;
  const before = home && !cancelled.value ? null : { target: base.own, place: { x: base.old.x + shiftIn(next, base.own), y: base.old.y } };
  return { layout: next, storyline, ghost: home ? null : { target, place: landed }, before };
});
watch(preview, (next) => {
  const moving = live.value;
  if (!next || !moving) return;
  const targets = new Map<string, NodePlace>([[moving.id, moving.card]]);
  next.layout.bands.forEach((band, index) => {
    const node = bandNode(band, index, next.layout, next.storyline);
    const within = (spot: { target: string; place: Point } | null) =>
      spot?.target === band.key ? { x: spot.place.x - band.position.x, y: spot.place.y - band.position.y } : undefined;
    const ghost = within(next.ghost);
    const before = within(next.before);
    // The band's data at once (its size glides), its place and size through the motion.
    const data = node.data as ActBandData;
    updateNode<ActBandData>(node.id, (shown) => ({ data: { ...data, ghost, before, band: { ...data.band, width: shown.data.band.width, height: shown.data.band.height } } }));
    targets.set(node.id, { ...band.position, width: band.width, height: band.height });
  });
  for (const scene of next.layout.scenes) if (scene.section.id !== moving.id) targets.set(scene.section.id, scene.position);
  // Vue Flow keeps the dragged scene under the pointer.
  motion.glide(targets, new Set([moving.id]));
});

function onNodesChange(changes: NodeChange[]): void {
  let finished = false;
  for (const change of changes) {
    if (change.type !== "position" || !movableIds.value.has(change.id)) continue;
    if (change.position) motion.note(change.id, change.position);
    // While dragging every change carries the place; letting go only says it ended (arrow keys send both at once).
    if (change.position && change.dragging && cancelled.value) {
      // A cancelled move only follows the pointer until it is let go.
      pending.set(change.id, change.position);
      if (live.value) live.value = { ...live.value, card: change.position };
    } else if (change.position && change.dragging) {
      // Vue Flow keeps the card under the pointer; where it lands (snapped or inserted) is outlined.
      const drop = dropOf(change.id, change.position);
      drops.set(change.id, drop);
      pending.set(change.id, change.position);
      overBand.value = drop.placement.target === drop.own ? null : drop.placement.target;
      live.value = { id: change.id, card: change.position, drop };
    } else if (change.position) {
      pending.set(change.id, change.position);
    }
    if (change.dragging) {
      dragging.value = true;
    } else if (pending.has(change.id)) {
      finished = true;
    }
  }
  if (!finished) return;
  clearTimeout(settle);
  // A drag that ended is reported at once (the card glides to where it lands); arrow-key moves are
  // held a moment, so a run of presses is one move and doesn't jump back in between.
  if (live.value) {
    report();
    return;
  }
  dragging.value = true;
  settle = setTimeout(report, MOVE_SETTLE_MS);
}

function report(): void {
  dragging.value = false;
  window.removeEventListener("keydown", cancelOnEscape, true);
  if (cancelled.value) pending.clear();
  cancelled.value = false;
  for (const [sectionId, point] of pending) {
    const drop = drops.get(sectionId);
    // Arrow-key moves stay in their act at the place they reached (in the act's own room).
    const own = actOf(sectionId);
    const local = { x: point.x - shiftIn(layout.value, own), y: point.y };
    apply(sectionId, drop?.own ?? own, drop?.placement ?? { target: own, place: local, shifted: new Map() });
  }
  pending.clear();
  drops.clear();
  grips.clear();
  base = null;
  overBand.value = null;
  guides.value = { x: [], y: [] };
  live.value = null;
  // After the page took the move into its draft (next tick), so nothing jumps back to the old places
  // first; always a new list, so Vue Flow drops what the preview moved even when nothing changed.
  void nextTick(() => {
    if (!dragging.value) show([...flowNodes.value]);
  });
}

/**
 * Tapping instead of dragging (phones, keyboard): while a scene is being moved (`taps.kind` "move")
 * the free places of every act show as targets, and tapping another scene inserts it there; while a
 * way is being drawn ("way") tapping another scene ends it there. Tapping the scene itself, Escape
 * or "Abbrechen" ends either.
 */
function tapScene(id: string): boolean {
  const taps = props.taps;
  if (!taps) return false;
  if (id === taps.id) {
    emit("taps-done");
    return true;
  }
  if (taps.kind === "way") {
    emit("connect", taps.id, id);
  } else {
    const target = actOf(id);
    const { group, others, taken } = arrangeAmong(sceneList(layout.value, target, taps.id), isSide(taps.id), props.view);
    const at = group.find((scene) => scene.id === id);
    const band = layout.value.bands.find((entry) => entry.key === target);
    if (at) apply(taps.id, actOf(taps.id), unshifted(insertAt(group, at, props.view, target, "before", others)));
    else if (band) {
      // A scene of the other kind (scene or side scene) takes no insert: the nearest free place beside it.
      const tapped = layout.value.scenes.find((scene) => scene.section.id === id)!.position;
      apply(taps.id, actOf(taps.id), unshifted({ target, place: landingAmong(band, taken, tapped, props.view, true), shifted: new Map() }));
    }
  }
  emit("taps-done");
  return true;
}

function tapTarget(target: DropTarget): void {
  const taps = props.taps;
  if (taps?.kind !== "move") return;
  apply(taps.id, actOf(taps.id), unshifted({ target: target.act, place: target.place, shifted: new Map() }));
  emit("taps-done");
}

function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape" && props.taps) {
    event.preventDefault();
    emit("taps-done");
  }
}
/** Below this zoom the targets are too small to tap; starting to tap zooms in on the scene. */
const TAP_ZOOM = 0.6;
watch(
  () => props.taps,
  (taps, before) => {
    if (taps && !before) window.addEventListener("keydown", onKey);
    if (!taps) window.removeEventListener("keydown", onKey);
    const scene = taps ? layout.value.scenes.find((entry) => entry.section.id === taps.id) : undefined;
    if (scene && viewport.value.zoom < TAP_ZOOM) {
      void setCenter(scene.position.x + SCENE_CARD.width / 2, scene.position.y + SCENE_CARD.height / 2, { zoom: TAP_ZOOM, duration: 200 });
    }
  },
);
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

function select(id: string | null): void {
  if (id?.startsWith("act:")) selection.value = { kind: "act", key: id.slice("act:".length) };
  else selection.value = id ? { kind: "scene", id } : null;
}

function selectWay(edgeId: string): void {
  selection.value = { kind: "way", key: edgeId.slice("way:".length) };
}

/** Only scenes, never a scene to itself; the page tells why anything else is refused. */
const isValidConnection = (connection: Connection) =>
  connection.source !== connection.target && !connection.source.startsWith("act:") && !connection.target.startsWith("act:");

function onConnect(connection: Connection): void {
  emit("connect", connection.source, connection.target);
}

function onEdgeUpdate({ edge, connection }: EdgeUpdateEvent): void {
  const key = edge.id.slice("way:".length);
  if (connection.source === edge.source && connection.target === edge.target) return;
  emit("reconnect", key, connection.source, connection.target);
  selection.value = { kind: "way", key };
}

/** Shows the whole storyline ("Alles zeigen"), at most at 100 %. */
async function fit(): Promise<void> {
  await fitView({ padding: 0.08, maxZoom: 1, duration: reduced.value ? 0 : 300 });
}

/** How far the canvas reaches (world units). */
const extent = computed(() => {
  const bands = layout.value.bands;
  if (bands.length === 0) return { left: 0, top: 0, right: 0, bottom: 0 };
  return {
    left: Math.min(...bands.map((band) => band.position.x)),
    top: Math.min(...bands.map((band) => band.position.y)),
    right: Math.max(...bands.map((band) => band.position.x + band.width)),
    bottom: Math.max(...bands.map((band) => band.position.y + band.height)),
  };
});
/** Room kept free at the edges of the opening view (screen pixels). */
const EDGE = 32;

/**
 * Opens readable: at 100 % at the act in focus, on the board at the act of the start scene (else
 * the first act), its start at the left edge. A storyline that fits at 100 % is shown whole.
 */
async function openView(): Promise<void> {
  const { width, height } = dimensions.value;
  const all = extent.value;
  if (!width || !height || (all.right - all.left + 2 * EDGE <= width && all.bottom - all.top + 2 * EDGE <= height)) {
    await fitView({ padding: 0.08, maxZoom: 1 });
    return;
  }
  const start = layout.value.scenes.find(({ section, neighbour }) => !neighbour && section.kind === "START");
  const key = props.view === "FOCUS" ? props.actKey : start ? actOf(start.section.id) : undefined;
  const band = layout.value.bands.find((entry) => entry.key === key) ?? layout.value.bands[0];
  if (!band) return;
  // The act's head always shows; what doesn't fit below continues off the view.
  await setViewport({ x: EDGE - band.position.x, y: EDGE / 2 - band.position.y, zoom: 1 });
}
onPaneReady(() => void openView());
watch(
  () => [props.view, props.actKey],
  async () => {
    selection.value = null;
    await nextTick();
    await openView();
  },
);

/** Whether the canvas reaches beyond the right edge of the view ("Weiter verschieben"). */
const moreAhead = computed(() => extent.value.right * viewport.value.zoom + viewport.value.x > dimensions.value.width + 20);
/** Moves the view on to the right by most of its width, not beyond the canvas. */
function panAhead(): void {
  const { x, y, zoom } = viewport.value;
  const width = dimensions.value.width;
  const next = Math.max(width - EDGE - extent.value.right * zoom, x - width * 0.6);
  void setViewport({ x: next, y, zoom }, { duration: reduced.value ? 0 : 400 });
}

const zoomTarget = computed(() => ({
  view: { k: viewport.value.zoom },
  baseK: 1,
  zoom: (factor: number) => void zoomTo(viewport.value.zoom * factor, { duration: 150 }),
  fit: () => void fit(),
}));

const miniMapClass = (node: { type?: string; data?: { section?: StorylineSectionSummary } }) =>
  node.type === "act" ? "minimap-act" : `minimap-scene minimap-${node.data?.section?.kind ?? "SCENE"}`;
</script>

<template>
  <div
    ref="root"
    class="storyline-canvas relative size-full"
    @keydown.capture="onGridKey"
  >
    <svg
      class="absolute size-0"
      aria-hidden="true"
    >
      <defs>
        <marker
          v-for="color in ROUTE_COLORS"
          :id="`storyline-way-${color}`"
          :key="color"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path
            d="M0 0 10 5 0 10z"
            :class="`way-arrow-${color}`"
          />
        </marker>
      </defs>
    </svg>
    <VueFlow
      :id="flowId"
      :nodes="shownNodes"
      :edges="flowEdges"
      :nodes-draggable="movable"
      :nodes-connectable="!!editable"
      :edges-updatable="!!editable"
      :is-valid-connection="isValidConnection"
      :edge-updater-radius="12"
      :elements-selectable="true"
      :select-nodes-on-drag="false"
      :delete-key-code="null"
      :selection-key-code="null"
      :multi-selection-key-code="null"
      :zoom-on-double-click="false"
      :min-zoom="0.1"
      :max-zoom="1.6"
      :aria-label="view === 'FOCUS' ? t('storylines.canvas.focusLabel') : t('storylines.canvas.boardLabel')"
      class="storyline-flow"
      @nodes-change="onNodesChange"
      @node-drag-start="onNodeDragStart"
      @node-click="({ node }) => tapScene(node.id) || select(node.id)"
      @edge-click="({ edge }) => selectWay(edge.id)"
      @connect="onConnect"
      @edge-update="onEdgeUpdate"
      @pane-click="select(null)"
    >
      <template #node-scene="node">
        <SceneNode
          :data="node.data"
          :selected="node.id === selectedId"
          @open="emit('open', $event)"
        />
      </template>
      <template #node-target="node">
        <DropTargetNode :data="node.data" />
      </template>
      <template #node-act="node">
        <ActBandNode
          :data="node.data"
          :state="node.id === `act:${overBand}` ? 'over' : changedActs?.has(node.data.band.key) ? 'changed' : null"
        />
      </template>
      <template #edge-way="edge">
        <WayEdge
          :id="edge.id"
          :source-x="edge.sourceX"
          :source-y="edge.sourceY"
          :target-x="edge.targetX"
          :target-y="edge.targetY"
          :source-position="edge.sourcePosition"
          :target-position="edge.targetPosition"
          :data="edge.data"
          :selected="edge.id === `way:${selectedWay}`"
        />
      </template>
      <MiniMap
        pannable
        zoomable
        :node-class-name="miniMapClass"
        :aria-label="t('storylines.canvas.overview')"
        class="hidden md:block"
      />
    </VueFlow>
    <svg
      v-if="guides.x.length > 0 || guides.y.length > 0"
      class="pointer-events-none absolute inset-0 z-10 size-full"
      aria-hidden="true"
    >
      <line
        v-for="x in guides.x"
        :key="`x${x}`"
        :x1="x * viewport.zoom + viewport.x"
        :x2="x * viewport.zoom + viewport.x"
        y1="0"
        y2="100%"
        class="canvas-guide"
      />
      <line
        v-for="y in guides.y"
        :key="`y${y}`"
        x1="0"
        x2="100%"
        :y1="y * viewport.zoom + viewport.y"
        :y2="y * viewport.zoom + viewport.y"
        class="canvas-guide"
      />
    </svg>
    <div
      v-if="taps"
      class="absolute inset-x-3 top-3 z-10 flex items-center gap-3 rounded-control bg-navy-900 px-4 py-2 text-sm text-parchment-card shadow-soft md:inset-x-auto md:left-1/2 md:-translate-x-1/2"
      role="status"
    >
      <span class="grow">{{ taps.kind === "move" ? t("storylines.canvas.taps.moveHint") : t("storylines.canvas.taps.wayHint") }}</span>
      <BaseButton
        variant="ghost"
        size="sm"
        class="text-parchment-card"
        @click="emit('taps-done')"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
    </div>
    <div class="absolute bottom-3 left-3 z-10 flex items-center gap-2">
      <ZoomBar :target="zoomTarget" />
      <BaseButton
        icon="aktion-vollbild"
        class="hidden shadow-soft md:inline-flex"
        @click="fit"
      >
        {{ t("storylines.canvas.showAll") }}
      </BaseButton>
    </div>
    <BaseButton
      v-if="moreAhead"
      icon-right="aktion-weiter"
      class="absolute top-1/2 right-0 z-10 -translate-y-1/2 rounded-r-none border-r-0 font-semibold text-brand shadow-soft"
      @click="panAhead"
    >
      {{ t("storylines.canvas.panAhead") }}
    </BaseButton>
  </div>
</template>

<style scoped>
.storyline-canvas :deep(.vue-flow) {
  /* A shade darker than the parchment of the acts, so their areas stand off it. */
  background-color: color-mix(in srgb, var(--color-parchment-sunk) 72%, var(--color-sepia));
  background-image: radial-gradient(circle, color-mix(in srgb, var(--color-earth) 30%, transparent) 1px, transparent 1px);
  background-size: 24px 24px;
}

.storyline-canvas :deep(.vue-flow__node) {
  border: 0;
  padding: 0;
  background: transparent;
  box-shadow: none;
}

.storyline-canvas :deep(.vue-flow__node:focus-visible) {
  outline: 3px solid var(--color-primary);
  outline-offset: 3px;
  border-radius: var(--radius-card);
}

.storyline-canvas :deep(.vue-flow__node.draggable) {
  cursor: grab;
}

.storyline-canvas :deep(.vue-flow__node.dragging) {
  cursor: grabbing;
}

.storyline-canvas :deep(.scene-plus-shown) {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  right: -1rem;
  border: 2px solid var(--color-parchment-card);
  border-radius: 9999px;
  background: var(--color-primary);
  color: var(--color-parchment-card);
  box-shadow: var(--shadow-soft);
  cursor: crosshair;
}

/* While a way is drawn or moved, the whole card of a scene takes it. */
.storyline-canvas :deep(.scene-drop) {
  inset: 0;
  width: auto;
  height: auto;
  transform: none;
  border: 0;
  border-radius: var(--radius-card);
  background: transparent;
  opacity: 0;
  pointer-events: none;
}

.storyline-canvas :deep(.connecting .scene-drop.connectable) {
  pointer-events: auto;
}

.storyline-canvas :deep(.scene-drop.vue-flow__handle-valid) {
  opacity: 1;
  outline: 3px solid var(--color-primary);
  outline-offset: 3px;
}

.storyline-canvas :deep(.vue-flow__edgeupdater) {
  fill: transparent;
  stroke: transparent;
  cursor: grab;
}

.storyline-canvas :deep(.vue-flow__edge.way-selected .vue-flow__edgeupdater) {
  fill: var(--color-parchment-card);
  stroke: var(--color-primary);
  stroke-width: 2;
}

/* Vue Flow lifts the selected scene's ways into their own layer; the labels stay above them, readable. */
.storyline-canvas :deep(.vue-flow__edge-labels) {
  z-index: 2;
}

.canvas-guide {
  stroke: var(--color-gold);
  stroke-width: 1.5;
  stroke-dasharray: 6 4;
}

.storyline-canvas :deep(.vue-flow__connection-path) {
  fill: none;
  stroke: var(--color-primary);
  stroke-width: 3;
  stroke-dasharray: 6 4;
}

.storyline-canvas :deep(.way-changed) {
  filter: drop-shadow(0 0 3px var(--color-gold));
}

.storyline-canvas :deep(.way-edge) {
  fill: none;
  stroke-linecap: round;
  transition: opacity 150ms;
}

.storyline-canvas :deep(.way-conditional) {
  stroke-dasharray: 9 6;
}

.storyline-canvas :deep(.way-faint) {
  opacity: 0.3;
}

.storyline-canvas :deep(.way-NONE) { stroke: var(--color-ink-3); }
.storyline-canvas :deep(.way-BURGUNDY) { stroke: var(--color-primary); }
.storyline-canvas :deep(.way-BLUE) { stroke: var(--color-tag-blue-ink); }
.storyline-canvas :deep(.way-GREEN) { stroke: var(--color-ok); }
.storyline-canvas :deep(.way-GOLD) { stroke: var(--color-gold); }
.storyline-canvas :deep(.way-VIOLET) { stroke: var(--color-violet); }
.storyline-canvas :deep(.way-SAND) { stroke: var(--color-tag-sand-ink); }
.storyline-canvas :deep(.way-ROSE) { stroke: var(--color-tag-rose-ink); }
.storyline-canvas :deep(.way-TEAL) { stroke: var(--color-avatar-teal); }
.way-arrow-NONE { fill: var(--color-ink-3); }
.way-arrow-BURGUNDY { fill: var(--color-primary); }
.way-arrow-BLUE { fill: var(--color-tag-blue-ink); }
.way-arrow-GREEN { fill: var(--color-ok); }
.way-arrow-GOLD { fill: var(--color-gold); }
.way-arrow-VIOLET { fill: var(--color-violet); }
.way-arrow-SAND { fill: var(--color-tag-sand-ink); }
.way-arrow-ROSE { fill: var(--color-tag-rose-ink); }
.way-arrow-TEAL { fill: var(--color-avatar-teal); }

.storyline-canvas :deep(.vue-flow__minimap) {
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-parchment-card);
  box-shadow: var(--shadow-soft);
}

.storyline-canvas :deep(.vue-flow__minimap-mask) {
  fill: color-mix(in srgb, var(--color-parchment-sunk) 70%, transparent);
}

.storyline-canvas :deep(.minimap-act) { fill: color-mix(in srgb, var(--color-gold) 15%, transparent); }
.storyline-canvas :deep(.minimap-scene) { fill: var(--color-primary); }
.storyline-canvas :deep(.minimap-START) { fill: var(--color-navy-900); }
.storyline-canvas :deep(.minimap-END) { fill: var(--color-earth); }
</style>

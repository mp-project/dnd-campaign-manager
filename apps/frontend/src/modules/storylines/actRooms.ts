import { type MaybeRefOrGetter, ref, toValue, watch } from "vue";

import type { ActRoom, CanvasView } from "./canvasLayout";

const storageKey = (storylineId: string, view: CanvasView) => `questaria.storylineActRooms.${storylineId}.${view}`;

/** At most this many places of extra room per direction, so a band can't be pulled endlessly. */
export const MAX_ACT_ROOM = 12;

function load(storylineId: string, view: CanvasView): Map<string, ActRoom> {
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey(storylineId, view)) ?? "{}") as unknown;
    if (!stored || typeof stored !== "object") return new Map();
    const rooms = new Map<string, ActRoom>();
    for (const [key, value] of Object.entries(stored)) {
      const room = value as Partial<ActRoom>;
      const columns = Number.isInteger(room.columns) ? Math.min(MAX_ACT_ROOM, Math.max(0, room.columns!)) : 0;
      const rows = Number.isInteger(room.rows) ? Math.min(MAX_ACT_ROOM, Math.max(0, room.rows!)) : 0;
      if (columns > 0 || rows > 0) rooms.set(key, { columns, rows });
    }
    return rooms;
  } catch {
    // A damaged entry: the acts start without extra room.
    return new Map();
  }
}

/**
 * Extra room acts are given by hand on a canvas (pulled at a selected band or set in the side
 * panel), to make room before scenes are moved in: only to structure the canvas, never saved, kept
 * per storyline and view for the browser tab (`sessionStorage`).
 */
export function useActRooms(storylineId: MaybeRefOrGetter<string | undefined>, view: MaybeRefOrGetter<CanvasView>) {
  const rooms = ref<ReadonlyMap<string, ActRoom>>(new Map());
  watch(
    () => [toValue(storylineId), toValue(view)] as const,
    ([id, current]) => (rooms.value = id ? load(id, current) : new Map()),
    { immediate: true },
  );

  function store(next: Map<string, ActRoom>): void {
    rooms.value = next;
    const id = toValue(storylineId);
    if (!id) return;
    try {
      if (next.size === 0) sessionStorage.removeItem(storageKey(id, toValue(view)));
      else sessionStorage.setItem(storageKey(id, toValue(view)), JSON.stringify(Object.fromEntries(next)));
    } catch {
      // Without storage the room lasts until the page is reloaded.
    }
  }

  /** Gives an act other room (none forgets it). */
  function set(actKey: string, room: ActRoom): void {
    const next = new Map(rooms.value);
    const columns = Math.min(MAX_ACT_ROOM, Math.max(0, room.columns));
    const rows = Math.min(MAX_ACT_ROOM, Math.max(0, room.rows));
    if (columns === 0 && rows === 0) next.delete(actKey);
    else next.set(actKey, { columns, rows });
    store(next);
  }

  /** Forgets the room of every act. */
  function clear(): void {
    store(new Map());
  }

  return { rooms, set, clear };
}

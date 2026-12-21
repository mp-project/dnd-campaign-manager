import { nextTick, type Ref, watch } from "vue";

import { flowFor, savedRecently } from "./effects";

/**
 * Entries of a list gliding to their new place when the list changes, and a golden shimmer over those
 * an editor just stored. `container` is positioned and holds the entries found by `selector`, in the
 * order of `rows`. With several containers (table and records) the visible one moves.
 */
export function useListMotion<Row extends { id: string }>(options: {
  containers: readonly Readonly<Ref<HTMLElement | undefined>>[];
  selector: string;
  rows: () => readonly Row[];
}): void {
  const visible = () => options.containers.map((container) => container.value).find((element) => element && element.getClientRects().length > 0);
  const itemsOf = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>(options.selector)].filter((item) => !item.inert);

  watch(options.rows, (rows, before) => {
    const container = visible();
    if (!container) return;
    const sameOrder = rows.length === before.length && rows.every((row, index) => row.id === before[index]!.id);
    const settle = sameOrder ? undefined : flowFor("list")?.captureList(container, itemsOf(container));
    const old = savedRecently() && before.length > 0 ? new Map(before.map((row) => [row.id, JSON.stringify(row)])) : null;
    const stored = old ? rows.flatMap((row, index) => (old.get(row.id) === JSON.stringify(row) ? [] : [index])) : [];
    if (!settle && stored.length === 0) return;

    void nextTick(() => {
      const items = itemsOf(container);
      settle?.(items);
      if (stored.length > 2) return;
      for (const index of stored) if (items[index]) flowFor("saved")?.shimmer(items[index], container);
    });
  });
}

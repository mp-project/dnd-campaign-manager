import { type Ref, watch } from "vue";

type OfferedFilter = { key: string; options: readonly { value: string }[] };

/**
 * Filters whose options come from the loaded rows (a place, a seat, a giver) lose a chosen value
 * once it is no longer offered (the last row with it archived, another list shown): otherwise it
 * would keep filtering every row out without showing up in the toolbar.
 */
export function pruneDerivedFilters(
  active: Ref<Record<string, string[]>>,
  filters: () => readonly OfferedFilter[],
  keys: readonly string[],
): void {
  watch(filters, (list) => {
    let changed = false;
    const next = { ...active.value };
    for (const key of keys) {
      const chosen = next[key];
      if (!chosen?.length) continue;
      const offered = new Set(list.find((filter) => filter.key === key)?.options.map((option) => option.value) ?? []);
      const kept = chosen.filter((value) => offered.has(value));
      if (kept.length !== chosen.length) {
        next[key] = kept;
        changed = true;
      }
    }
    if (changed) active.value = next;
  });
}

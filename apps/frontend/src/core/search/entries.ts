import { inject, type InjectionKey } from "vue";

import type { FrontendModule, SearchEntry } from "@/core/modules";

/** The modules' search entries, provided once in `main.ts` (like the navigation entries). */
export const SEARCH_ENTRIES: InjectionKey<readonly SearchEntry[]> = Symbol("searchEntries");

export function searchEntriesOf(modules: readonly FrontendModule[]): SearchEntry[] {
  return modules.flatMap((module) => module.search ?? []);
}

export function useSearchEntries(): readonly SearchEntry[] {
  return inject(SEARCH_ENTRIES, []);
}

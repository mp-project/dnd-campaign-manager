import { inject, type InjectionKey } from "vue";

import type { FrontendModule, SearchContentKind, SearchEntry } from "@/core/modules";

/** The modules' search entries, provided once in `main.ts` (like the navigation entries). */
export const SEARCH_ENTRIES: InjectionKey<readonly SearchEntry[]> = Symbol("searchEntries");

export function searchEntriesOf(modules: readonly FrontendModule[]): SearchEntry[] {
  return modules.flatMap((module) => module.search ?? []);
}

export function useSearchEntries(): readonly SearchEntry[] {
  return inject(SEARCH_ENTRIES, []);
}

/** The modules' kinds of content the general search finds, provided once in `main.ts`. */
export const SEARCH_CONTENT_KINDS: InjectionKey<readonly SearchContentKind[]> = Symbol("searchContentKinds");

export function searchContentKindsOf(modules: readonly FrontendModule[]): SearchContentKind[] {
  return modules.flatMap((module) => module.content ?? []);
}

export function useSearchContentKinds(): readonly SearchContentKind[] {
  return inject(SEARCH_CONTENT_KINDS, []);
}

import { computed, type MaybeRefOrGetter, onScopeDispose, shallowReactive, toValue } from "vue";
import type { RouteLocationRaw } from "vue-router";

import type { IconName } from "@/components/base/iconNames";

/** Something the open page offers in the bottom bar's fan on phones: a place to go, something to do, or both in turn. */
export type PageOption = { id: string; label: string; icon?: IconName; active?: boolean; to?: RouteLocationRaw; action?: () => void };
/** `section`: a part of the page (tabs); `action`: what can be done on it; `pinned`: a pinned window. */
export type PageOptionKind = "section" | "action" | "pinned";

const offered = shallowReactive(new Map<symbol, { kind: PageOptionKind; options: () => PageOption[] }>());

/** Offers options while the calling component lives. Tabs with addresses and `ListPageHeader` do it by themselves. */
export function offerPageOptions(kind: PageOptionKind, options: MaybeRefOrGetter<PageOption[]>): void {
  const key = Symbol(kind);
  offered.set(key, { kind, options: () => toValue(options) });
  onScopeDispose(() => offered.delete(key));
}

/** What is offered of one kind right now. */
export function usePageOptions(kind: PageOptionKind) {
  return computed(() => [...offered.values()].filter((entry) => entry.kind === kind).flatMap((entry) => entry.options()));
}

/** Whether the page runs in the build's prerendering (`scripts/prerender.ts` sets the flag). */
export function isPrerendering(): boolean {
  return typeof window !== "undefined" && (window as { __QUESTARIA_PRERENDER__?: boolean }).__QUESTARIA_PRERENDER__ === true;
}

const holds = new Set<Promise<unknown>>();

/**
 * Parts loaded later (lazy showcases) hold the prerendering until they are in, so the saved HTML is
 * complete; `usePageMeta` waits for every hold before it marks the page ready. Outside prerendering
 * it does nothing.
 */
export function holdPrerender(work: Promise<unknown>): void {
  if (!isPrerendering()) return;
  holds.add(work);
  void work.finally(() => holds.delete(work));
}

/** Waits until every hold registered so far (and any added meanwhile) is settled. */
export async function prerenderHoldsSettled(): Promise<void> {
  while (holds.size > 0) await Promise.allSettled([...holds]);
}

/**
 * jsdom has no `matchMedia`; GSAP's ScrollTrigger needs one when it registers. No query matches,
 * like a desktop browser without reduced motion. Tests stub their own where it matters.
 */
if (typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

/**
 * jsdom's `Range` has no layout methods; ProseMirror asks for them when it scrolls the selection
 * into view (Tiptap's `scrollIntoView`, sometimes after the test moved on). An empty rectangle
 * is what an element without layout reports in jsdom as well.
 */
if (typeof Range !== "undefined") {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0);
  if (typeof Range.prototype.getBoundingClientRect !== "function") {
    Range.prototype.getBoundingClientRect = emptyRect;
  }
  if (typeof Range.prototype.getClientRects !== "function") {
    Range.prototype.getClientRects = () =>
      ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  }
}

/** jsdom lays nothing out, so it has no `scrollIntoView` either. */
if (typeof Element.prototype.scrollIntoView !== "function") {
  Element.prototype.scrollIntoView = () => {};
}

/**
 * Node's own Web Storage would shadow jsdom's `localStorage`/`sessionStorage` with an unusable
 * one (`--no-experimental-webstorage` in vitest.config.ts turns it off). Fail loudly if a pool
 * change ever lets it back in instead of letting storage tests fail in odd ways.
 */
if (!(window.localStorage instanceof window.Storage) || !(window.sessionStorage instanceof window.Storage)) {
  throw new Error("Tests need jsdom's Web Storage, but Node's own shadows it.");
}

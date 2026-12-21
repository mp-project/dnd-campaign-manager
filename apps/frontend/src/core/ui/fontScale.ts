/** The account's text size, in percent of the browser's. */
export const FONT_SCALE = { min: 90, max: 125, step: 5, default: 100 } as const;

/**
 * Applies the account's text size. Sizes are in rem, so the root size (`main.css`) scales text,
 * controls and spacing; it adds the step up of wide windows. 100 removes the override.
 */
export function setFontScale(scale: number): void {
  if (typeof document === "undefined") return;
  if (scale === FONT_SCALE.default) document.documentElement.style.removeProperty("--text-scale");
  else document.documentElement.style.setProperty("--text-scale", String(scale / 100));
}

/** The root size the rule in `main.css` makes of a text size, as a factor, with the window's step up. */
export function rootScale(scale: number, step: number): number {
  const own = scale / 100;
  return own + step * Math.min(1, Math.max(0, (1.25 - own) * 4));
}

/** What a text size would look like, in rem of the size that applies now. */
export function previewFontSize(scale: number, current: number): string {
  const step = Number(getComputedStyle(document.documentElement).getPropertyValue("--room-step")) || 0;
  return `${rootScale(scale, step) / rootScale(current, step)}rem`;
}

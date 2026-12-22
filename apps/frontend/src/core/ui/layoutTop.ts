/**
 * An element's place on the page as laid out, whatever transform moves it at the moment: an entry
 * waiting for its `v-reveal` sits lower on screen than where it will stand.
 */
export function layoutTop(element: HTMLElement): number {
  let top = 0;
  for (let part: Element | null = element; part instanceof HTMLElement; part = part.offsetParent) top += part.offsetTop;
  return top;
}

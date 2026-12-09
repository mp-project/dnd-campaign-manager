/**
 * A name inside a translated sentence ("Steht unter Rovan", "Verbündet mit der Nordtorwache"), so
 * the name can be a link wherever the language puts it: translate with `{ name: NAME_MARK }`, then
 * split around the mark.
 */

/** Stands in for the name in the sentence (`t(key, { name: NAME_MARK })`). */
export const NAME_MARK = "\u0000";

/** The text before and after the name. */
export function aroundName(sentence: string): { before: string; after: string } {
  const [before = "", after = ""] = sentence.split(NAME_MARK);
  return { before, after };
}

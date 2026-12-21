/** A mention as stored in text: `@[Display name](type:id)`, `type` `user` or an asset type in lower case. */
export type Mention = { name: string; type: string; id: string };

const MENTIONS = /@\[([^\]\n]+)\]\(([a-z][a-z0-9_-]*):([A-Za-z0-9_-]+)\)/g;

/** Every mention of a text, in order. */
export function mentionsIn(text: string): Mention[] {
  return [...text.matchAll(MENTIONS)].map((match) => ({ name: match[1]!, type: match[2]!, id: match[3]! }));
}

/**
 * The text with each mention replaced: `to` answers the id it should name now, or null for its
 * plain name (what it named is gone).
 */
export function replaceMentions(text: string, to: (mention: Mention) => string | null): string {
  if (!text.includes("@[")) return text;

  return text.replace(MENTIONS, (whole, name: string, type: string, id: string) => {
    const next = to({ name, type, id });

    return next === null ? name : next === id ? whole : `@[${name}](${type}:${next})`;
  });
}

/** A value (a record of an export) with `replaceMentions` applied to every string inside it. */
export function replaceMentionsDeep<T>(value: T, to: (mention: Mention) => string | null): T {
  if (typeof value === "string") return replaceMentions(value, to) as T;
  if (Array.isArray(value)) return value.map((item) => replaceMentionsDeep(item, to)) as T;
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceMentionsDeep(item, to)])) as T;
  }
  return value;
}

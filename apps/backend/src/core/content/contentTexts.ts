/** A text of a content type that a translation may hold in another language. */
type ContentTextField = { kind: "line" | "markdown"; maxLength: number };

/**
 * The texts of a content type by where they lie in its stored row: `*` stands for each element of a
 * list, `**` for any depth (`sections.*.title`, `prerequisites.**.description`).
 */
export type ContentTextFields = Readonly<Record<string, ContentTextField>>;

export const line = (maxLength: number): ContentTextField => ({ kind: "line", maxLength });
export const markdown = (maxLength: number): ContentTextField => ({ kind: "markdown", maxLength });

/** One text of a piece of content: `path` finds it again, also once its list was reordered. */
export type ContentText = ContentTextField & {
  path: string;
  pattern: string;
  value: string;
  /** The names of the elements it lies in, from outside to inside. */
  within: string[];
};

type Json = Record<string, unknown>;

const IDENTITY = ["key", "id", "code", "targetId", "level"] as const;
const NAMES = ["name", "title", "label"] as const;
/** Words only: numbers, dice and codes (`FIRE`) read the same in every language. */
const isText = (value: string): boolean => /\p{L}{2}/u.test(value) && !/^[A-Z0-9_]+$/.test(value);

const isRecord = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

const escaped = (segment: string): string => segment.replaceAll("~", "~0").replaceAll("/", "~1");

/** How each element of a list is found again: by its key, else by its place. */
function segmentsOf(list: readonly unknown[]): string[] {
  const seen = new Map<string, number>();

  return list.map((element, index) => {
    const name = isRecord(element)
      ? IDENTITY.find((candidate) => typeof element[candidate] === "string" || typeof element[candidate] === "number")
      : undefined;
    const segment = name ? `${name}:${escaped(String((element as Json)[name]))}` : `#${index}`;
    const count = seen.get(segment) ?? 0;

    seen.set(segment, count + 1);
    return count === 0 ? segment : `${segment}~2${count}`;
  });
}

function patternOf(pattern: string): RegExp {
  const parts = pattern.split(".").map((part) => (part === "**" ? "(?:[^.]+\\.)*" : `${part === "*" ? "\\*" : part}\\.`));

  return new RegExp(`^${parts.join("")}$`);
}

const compiled = new WeakMap<ContentTextFields, { pattern: string; matches: RegExp; field: ContentTextField }[]>();

function compile(fields: ContentTextFields) {
  const known = compiled.get(fields) ?? Object.entries(fields).map(([pattern, field]) => ({ pattern, matches: patternOf(pattern), field }));

  compiled.set(fields, known);
  return known;
}

/** Every text of a stored row that a translation may hold, in the order the fields are declared. */
export function contentTextsOf(row: Json, fields: ContentTextFields): ContentText[] {
  const patterns = compile(fields);
  const found: { order: number; text: ContentText }[] = [];
  const walk = (value: unknown, path: string[], shape: string, within: string[]): void => {
    if (typeof value === "string") {
      const order = patterns.findIndex(({ matches }) => matches.test(shape));
      const match = patterns[order];

      if (match && isText(value)) {
        found.push({ order, text: { ...match.field, path: path.join("/"), pattern: match.pattern, value, within } });
      }
    } else if (Array.isArray(value)) {
      const segments = segmentsOf(value);

      value.forEach((element, index) => {
        const name = isRecord(element) ? NAMES.map((candidate) => element[candidate]).find((text) => typeof text === "string") : undefined;

        walk(element, [...path, segments[index] as string], `${shape}*.`, typeof name === "string" ? [...within, name] : within);
      });
    } else if (isRecord(value)) {
      for (const [key, element] of Object.entries(value)) walk(element, [...path, escaped(key)], `${shape}${key}.`, within);
    }
  };

  walk(row, [], "", []);
  return found.sort((a, b) => a.order - b.order).map(({ text }) => text);
}

/**
 * The row with its texts in another language. What the translation doesn't hold, or holds for
 * something the content no longer has, stays the original.
 */
export function withContentTexts<T>(row: T, texts: Readonly<Record<string, string>>): T {
  const entries = Object.entries(texts);

  if (entries.length === 0) return row;
  const place = (value: unknown, open: readonly (readonly [string[], string])[]): unknown => {
    const own = open.find(([path]) => path.length === 0);

    if (own) return typeof value === "string" ? own[1] : value;
    const below = new Map<string, [string[], string][]>();

    for (const [[head = "", ...rest], text] of open) below.set(head, [...(below.get(head) ?? []), [rest, text]]);
    if (Array.isArray(value)) {
      const segments = segmentsOf(value);

      return value.map((element, index) => {
        const inside = below.get(segments[index] as string);

        return inside ? place(element, inside) : element;
      });
    }
    if (!isRecord(value)) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, element]) => {
        const inside = below.get(escaped(key));

        return [key, inside ? place(element, inside) : element];
      }),
    );
  };

  return place(
    row,
    entries.map(([path, text]) => [path.split("/"), text] as const),
  ) as T;
}

/** The part of the texts below a prefix, for a row stored apart from its content (`statBlock`). */
export function contentTextsBelow(texts: Readonly<Record<string, string>>, prefix: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(texts).flatMap(([path, text]) => (path.startsWith(`${prefix}/`) ? [[path.slice(prefix.length + 1), text]] : [])),
  );
}

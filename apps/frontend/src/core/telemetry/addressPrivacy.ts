/**
 * What may leave the browser about addresses (Faro, Sentry, logs). Queries and fragments carry tokens and email addresses
 * (`/passwort-zuruecksetzen?token=`, `/invitations/accept#token=`), slugs carry campaign and content
 * names (`/k/<short id>-<name>`). Every address in an item keeps its path with the short ids only;
 * those are pseudonymous and enough to tell pages apart.
 */
const SHORT_ID_WITH_SLUG = /\/([1-9A-HJ-NP-Za-km-z]{22})-[^/?#\s]+/g;
const ADDRESS = /^(https?:\/\/|\/)/;
const MAX_DEPTH = 12;

export function scrubAddress(value: string): string {
  if (!ADDRESS.test(value)) return value;
  const cut = value.search(/[?#]/);
  const withoutQuery = cut === -1 ? value : value.slice(0, cut);
  return withoutQuery.replace(SHORT_ID_WITH_SLUG, "/$1");
}

/** Every address inside a text, also in the middle ("failed to load https://…?token=…"). */
export function scrubText(text: string): string {
  return text.replace(/(https?:\/\/|\/)[^\s"'<>]*/g, (address) => scrubAddress(address));
}

/**
 * Returns a copy of `value` with every address scrubbed (strings anywhere in objects and arrays,
 * also addresses in the middle of a text).
 */
export function scrubAddresses<T>(value: T, depth = 0): T {
  if (typeof value === "string") return scrubText(value) as T;
  if (depth > MAX_DEPTH || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((entry: unknown) => scrubAddresses(entry, depth + 1)) as T;

  const copy: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) copy[key] = scrubAddresses(entry, depth + 1);
  return copy as T;
}

/**
 * Like `scrubAddresses`, without a depth limit: a Session Replay recording holds the whole page
 * (links with slugs at any depth). Walks iteratively, so deep pages can't overflow the stack.
 */
export function scrubDeep<T>(value: T): T {
  if (typeof value === "string") return scrubText(value) as T;
  if (value === null || typeof value !== "object") return value;

  const root: { value: unknown } = { value: Array.isArray(value) ? [...value] : { ...value } };
  const pending: Record<string | number, unknown>[] = [root.value as Record<string, unknown>];
  while (pending.length > 0) {
    const node = pending.pop() as Record<string | number, unknown>;
    for (const key of Object.keys(node)) {
      const entry = node[key];
      if (typeof entry === "string") node[key] = scrubText(entry);
      else if (entry !== null && typeof entry === "object") {
        const copy = Array.isArray(entry) ? [...entry] : { ...(entry as object) };
        node[key] = copy;
        pending.push(copy as Record<string, unknown>);
      }
    }
  }
  return root.value as T;
}

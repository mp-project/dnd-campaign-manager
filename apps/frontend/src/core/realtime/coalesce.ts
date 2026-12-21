import type { InvalidateMessage } from "@dnd/contracts";

/** How long a resource rests after it was handled, before its next change is handled. */
export const REST_MS = 2_000;

/** The ids of both messages; none when one of them means "anything of this resource". */
function merged(first: InvalidateMessage, second: InvalidateMessage): InvalidateMessage {
  const { ids: firstIds, ...message } = first;
  return firstIds && second.ids ? { ...message, ids: [...new Set([...firstIds, ...second.ids])] } : message;
}

/**
 * Handles the first change of a resource at once (after `delay`), and those following while it rests
 * together once the rest is over: an import writing hundreds of entries would otherwise load every
 * open list again for each of them. Returns the receiver and what drops everything waiting.
 */
export function coalesceInvalidates(handle: (message: InvalidateMessage) => void, delay: () => number) {
  type Entry = { timer: number; waiting: InvalidateMessage | null };
  const entries = new Map<string, Entry>();

  function run(key: string, entry: Entry): void {
    const message = entry.waiting;
    if (!message) {
      entries.delete(key);
      return;
    }
    entry.waiting = null;
    entry.timer = window.setTimeout(() => run(key, entry), REST_MS);
    handle(message);
  }

  return {
    receive(message: InvalidateMessage): void {
      const key = `${message.resource}:${message.campaignId ?? ""}`;
      const known = entries.get(key);
      if (known) {
        known.waiting = known.waiting ? merged(known.waiting, message) : message;
        return;
      }
      const entry: Entry = { timer: 0, waiting: message };
      entries.set(key, entry);
      entry.timer = window.setTimeout(() => run(key, entry), delay());
    },
    stop(): void {
      for (const entry of entries.values()) window.clearTimeout(entry.timer);
      entries.clear();
    },
  };
}

import { currentSessionId } from "@/core/auth/clerk";
import { logger } from "@/core/log";

import type { Letter } from "./api";

const KEY = "questaria.letters.announced";

type Announced = { session: string | null; ids: string[] };

function read(): Announced {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<Announced> | null;
    return { session: stored?.session ?? null, ids: Array.isArray(stored?.ids) ? stored.ids : [] };
  } catch (error) {
    // A broken or blocked storage only means letters are announced again.
    logger.warn("Announced letters could not be read", { error });
    return { session: null, ids: [] };
  }
}

function write(value: Announced): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(value));
  } catch (error) {
    // Without storage the note may come again after a reload; nothing else depends on it.
    logger.warn("Announced letters could not be saved", { error });
  }
}

/**
 * The unread letters this sign-in hasn't pointed out yet, marked as pointed out now: a new letter
 * once when it arrives, the waiting ones once after signing in. A reload of the tab keeps the
 * list; a new session (signing in again) starts it anew.
 */
export function takeUnannounced(letters: readonly Letter[]): Letter[] {
  const session = currentSessionId();
  const stored = read();
  const known = new Set(stored.session === session ? stored.ids : []);
  const fresh = letters.filter((letter) => !letter.readAt && !known.has(letter.id));

  if (fresh.length) {
    write({ session, ids: [...known, ...fresh.map((letter) => letter.id)] });
  }

  return fresh;
}

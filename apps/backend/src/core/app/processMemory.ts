/**
 * What an app remembers in its own process beyond the cache store: short-lived shortcuts
 * (refused identities, noted sessions, resolved features, rate-limit counters without Redis). Each
 * part registers how it forgets; `forget` empties them all.
 *
 * Production never calls it: the entries expire on their own and only ever save work. Tests keep
 * one app per file and empty the database before every test, so they forget too, or an entry of a
 * row from an earlier test would answer for a new row with the same id.
 */
export type ProcessMemory = {
  register(forget: () => void): void;
  forget(): void;
};

export function createProcessMemory(): ProcessMemory {
  const parts: (() => void)[] = [];

  return {
    register: (forget) => {
      parts.push(forget);
    },
    forget: () => {
      for (const forget of parts) forget();
    },
  };
}

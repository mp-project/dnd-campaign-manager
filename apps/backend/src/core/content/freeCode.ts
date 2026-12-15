/**
 * The code a copy of content gets: `base` while it is free, else `base-2`, `base-3` … (shortened so
 * it stays within `maxLength`). `taken` are the codes of the scope that are `base` or `base-<…>`;
 * callers read them under a lock per scope and base, so two copies at once don't pick the same one.
 */
export function nextFreeCode(base: string, taken: Iterable<string>, maxLength: number): string {
  const used = new Set(taken);

  if (!used.has(base)) return base;

  for (let suffix = 2; ; suffix += 1) {
    const ending = `-${suffix}`;
    const code = `${base.slice(0, maxLength - ending.length).replace(/-+$/, "")}${ending}`;

    if (!used.has(code)) return code;
  }
}

/**
 * What every code `nextFreeCode` may hand out for `base` starts with: `base` shortened as far as a
 * long suffix shortens it. Callers read the taken codes as those starting with it, so a copy of a
 * code close to the maximum length sees the shortened copies made before.
 */
export function freeCodePrefix(base: string, maxLength = 100): string {
  return base.slice(0, Math.max(1, maxLength - 12)).replace(/-+$/, "");
}

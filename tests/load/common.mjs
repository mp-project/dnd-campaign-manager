/**
 * Shared settings of the local load tests (`tests/load`). Only against the local stack: the API
 * accepts load-test tokens only with `LOAD_TEST_IDENTITY_SECRET` set, which it refuses outside
 * NODE_ENV=development.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const API = process.env.LOAD_API ?? "http://api.localhost:5301/api/v1";
export const REALTIME = process.env.LOAD_REALTIME ?? "http://api.localhost:5302";
export const SEED_FILE = fileURLToPath(new URL("./.seed.json", import.meta.url));

const SECRET = process.env.LOAD_TEST_IDENTITY_SECRET;
const LOCAL = /^https?:\/\/([a-z0-9-]+\.)*localhost(:\d+)?(\/|$)|^https?:\/\/127\.0\.0\.1(:\d+)?(\/|$)/;

/** Refuses anything but a local address and a missing secret before a single request goes out. */
export function assertLocal() {
  for (const address of [API, REALTIME]) {
    if (!LOCAL.test(address)) throw new Error(`Load tests run only against the local stack, not ${address}`);
  }
  if (!SECRET) throw new Error("Set LOAD_TEST_IDENTITY_SECRET (the value of apps/backend/.env)");
}

/** The bearer token of synthetic account n. */
export const tokenOf = (n) => `load-test:${SECRET}:${n}`;

/** A request as account n; throws with status and code unless the answer is 2xx or `allowed`. */
export async function call(n, method, path, body, allowed = []) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${tokenOf(n)}`, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok && !allowed.includes(response.status)) {
    throw new Error(`${method} ${path} as ${n}: ${response.status} ${data?.code ?? ""}`);
  }
  return { status: response.status, data };
}

/** Runs `work` for every item with at most `limit` at a time. */
export async function inParallel(items, limit, work) {
  const results = [];
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

export const readSeed = () => JSON.parse(readFileSync(SEED_FILE, "utf8"));

/** `--name value` arguments as numbers, with defaults. */
export function numberArgs(defaults) {
  const values = { ...defaults };
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index]?.replace(/^--/, "");
    if (!key || !(key in values)) throw new Error(`Unknown argument ${args[index]}; known: ${Object.keys(values).join(", ")}`);
    values[key] = Number(args[index + 1]);
  }
  return values;
}

/** Percentile of sorted numbers. */
export function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

import { createHash, randomBytes } from "node:crypto";

/**
 * The uuid checks of the backend, in one place.
 *
 * `UUID_PATTERN` accepts every value a Postgres `uuid` column accepts in canonical form; use it to
 * decide whether a value can be looked up as an id (free text must not reach a uuid column).
 * `RFC_UUID_PATTERN` additionally requires an RFC 9562 version (1–8) and variant; use it to
 * validate ids that this application or a client created.
 */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const RFC_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * A name-based uuid (RFC 9562 version 5, SHA-1): the same namespace and name always give the same
 * id. For ids that must come out equal however often they are made, e.g. one row per source.
 */
export function nameBasedUuid(namespace: string, name: string): string {
  const namespaceBytes = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const hash = createHash("sha1").update(namespaceBytes).update(name, "utf8").digest();
  hash[6] = (hash[6]! & 0x0f) | 0x50;
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * A time-ordered uuid (RFC 9562 version 7): 48 bits of milliseconds, then random bits. Ids made
 * later sort later, so log events and other records keep their order by id.
 */
export function timeOrderedUuid(now: number = Date.now()): string {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(now, 0, 6);
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

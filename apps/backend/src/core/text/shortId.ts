/**
 * The URL form of an id as the frontend writes it (`toShortId` of `@dnd/contracts`, which the
 * backend build can't import): the UUID in Base58, always 22 characters. Used for links in push
 * messages and mails; `tests/unit/shortId.test.ts` compares it with the package.
 */
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE = 58n;
const LENGTH = 22;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toShortId(uuid: string): string {
  if (!UUID_PATTERN.test(uuid)) {
    throw new TypeError("Not a UUID");
  }
  let value = BigInt(`0x${uuid.replaceAll("-", "")}`);
  let digits = "";
  while (value > 0n) {
    digits = ALPHABET[Number(value % BASE)] + digits;
    value /= BASE;
  }
  return digits.padStart(LENGTH, ALPHABET[0]);
}

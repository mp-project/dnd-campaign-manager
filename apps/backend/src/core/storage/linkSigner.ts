import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** What a signed link names: a row by its id, a small number the owner gives meaning, the expiry. */
type SignedLink = {
  id: string;
  /** 0..255; e.g. which variant of a file. */
  tag: number;
  /** Epoch milliseconds, whole seconds. */
  expiresAt: number;
};

const PAYLOAD_BYTES = 16 + 1 + 6;
const MAC_BYTES = 32;

/**
 * Links to the API's own content routes for storages a browser can't fetch from itself (local and
 * in-memory storage, i.e. development and tests). The token names a uuid, a tag and the expiry
 * with an HMAC over them, so the route needs no session, like a signed S3 link. It is binary and
 * short, because Fastify limits path parameters to 100 characters. The key is random per process:
 * links die with a restart, and several API instances would need a shared key, but production
 * always uses S3.
 */
export class LinkSigner {
  constructor(private readonly key: Buffer = randomBytes(32)) {}

  sign(link: SignedLink): string {
    const payload = Buffer.alloc(PAYLOAD_BYTES);

    Buffer.from(link.id.replaceAll("-", ""), "hex").copy(payload, 0);
    payload.writeUInt8(link.tag, 16);
    payload.writeUIntBE(Math.floor(link.expiresAt / 1000), 17, 6);

    return Buffer.concat([payload, this.mac(payload)]).toString("base64url");
  }

  /** Null for a token that is damaged, foreign or expired. */
  verify(token: string, now: number = Date.now()): SignedLink | null {
    const bytes = Buffer.from(token, "base64url");

    if (bytes.length !== PAYLOAD_BYTES + MAC_BYTES || bytes.toString("base64url") !== token) {
      return null;
    }

    const payload = bytes.subarray(0, PAYLOAD_BYTES);

    if (!timingSafeEqual(bytes.subarray(PAYLOAD_BYTES), this.mac(payload))) {
      return null;
    }

    const expiresAt = payload.readUIntBE(17, 6) * 1000;

    if (expiresAt <= now) {
      return null;
    }

    const hex = payload.subarray(0, 16).toString("hex");

    return {
      id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
      tag: payload.readUInt8(16),
      expiresAt,
    };
  }

  private mac(payload: Buffer): Buffer {
    return createHmac("sha256", this.key).update(payload).digest();
  }
}

import { LinkSigner } from "#core/storage/linkSigner";
import type { MediaVariantRow } from "#src/modules/media/domain/repository/MediaRepository";

type VariantKind = MediaVariantRow["kind"];

/** What a signed media link names; the rights were checked when it was handed out. */
type SignedMediaLink = {
  mediaId: string;
  kind: VariantKind | null;
  /** Epoch milliseconds, whole seconds. */
  expiresAt: number;
};

const KINDS: readonly (VariantKind | null)[] = [null, "THUMBNAIL", "DISPLAY"];

/** Links to `GET /media/links/:token`: a file and which of its variants (`LinkSigner`). */
export class MediaLinkSigner {
  constructor(private readonly signer: LinkSigner = new LinkSigner()) {}

  sign(link: SignedMediaLink): string {
    return this.signer.sign({ id: link.mediaId, tag: KINDS.indexOf(link.kind), expiresAt: link.expiresAt });
  }

  /** Null for a token that is damaged, foreign or expired. */
  verify(token: string, now: number = Date.now()): SignedMediaLink | null {
    const signed = this.signer.verify(token, now);
    const kind = signed ? KINDS[signed.tag] : undefined;

    return signed && kind !== undefined ? { mediaId: signed.id, kind, expiresAt: signed.expiresAt } : null;
  }
}

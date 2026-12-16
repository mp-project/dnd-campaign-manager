import type { AssetMedia } from "./api";

/** A file's state as the API names it: only `READY` files are shown or played. */
export type MediaFileStatus = Extract<AssetMedia, { view: "FULL" }>["media"]["status"];

/** `pending` while the virus scan runs, `blocked` once malware was found, else null. */
export function scanStateOf(status: MediaFileStatus | null | undefined): "pending" | "blocked" | null {
  if (status === "PENDING") return "pending";
  if (status === "QUARANTINED") return "blocked";
  return null;
}

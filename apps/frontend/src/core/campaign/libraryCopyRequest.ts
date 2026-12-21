import { shallowRef } from "vue";

/**
 * What the library copy dialog (`LibraryCopyHost`) is asked for: chosen library content into a
 * campaign to pick (`toCampaign`), or library content of one kind to pick into the open campaign
 * (`fromLibrary`).
 */
export type LibraryCopyRequest =
  | { mode: "toCampaign"; assetIds: string[]; title: string }
  | { mode: "fromLibrary"; campaign: { id: string; slug: string; name: string }; assetType: string };

export const libraryCopyRequest = shallowRef<LibraryCopyRequest | null>(null);

/** Opens the library copy dialog. */
export function openLibraryCopy(request: LibraryCopyRequest): void {
  libraryCopyRequest.value = request;
}

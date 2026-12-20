import { ref } from "vue";

import type { CampaignImport, OwnCampaignImport } from "./api";

/** The import whose problems the details dialog shows (`ImportDetailsDialog`), null while it is closed. */
export const importDetails = ref<CampaignImport | OwnCampaignImport | null>(null);

export function openImportDetails(row: CampaignImport | OwnCampaignImport): void {
  importDetails.value = row;
}

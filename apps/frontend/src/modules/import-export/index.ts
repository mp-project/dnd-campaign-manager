import { defineAsyncComponent } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { defineFrontendModule } from "@/core/modules";

import { exportsChanged } from "./model";

/**
 * Exports (and later imports) of a campaign: the settings tab „Daten“ (`/k/<campaign>/einstellungen/daten`,
 * game master and editors) asks the worker for a ZIP file of the whole campaign, shows its progress
 * live and offers it for download for a week. A finished export this tab asked for is a toast anywhere.
 */
export const importExportModule = defineFrontendModule({
  name: "import-export",
  search: [
    {
      id: "campaign-export",
      kind: "action",
      label: "import-export.search.export",
      keywords: "import-export.search.exportKeywords",
      icon: "aktion-export",
      route: "campaign-settings-data",
      area: "campaign",
      permission: "importExport.export",
    },
  ],
  realtime: [
    {
      resource: "exports",
      invalidate: (message, queryClient) => {
        exportsChanged.value += 1;
        return message.campaignId
          ? queryClient.invalidateQueries({ queryKey: campaignKey(message.campaignId, "exports") })
          : undefined;
      },
    },
  ],
  shell: { surface: defineAsyncComponent(() => import("./components/ExportReadyWatcher.vue")) },
});

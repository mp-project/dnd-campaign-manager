import type { QueryClient } from "@tanstack/vue-query";
import { defineAsyncComponent } from "vue";

import { campaignKey, meKey } from "@/core/api/queryClient";
import { localizedRoutes } from "@/core/i18n/localizedRoutes";
import type { LetterSubject } from "@/core/letters";
import { defineFrontendModule } from "@/core/modules";

import { exportsChanged, importsChanged } from "./model";
import { contentUpdatesQuery } from "./queries";

/** Queries below `imports` an import changes only once it is written, not with every step of it. */
const SETTLED_WITH_IMPORT: ReadonlySet<string> = new Set(["updates", "origins", "license", "translation"]);
/** Longer than the pause between two progress messages of a running import. */
const QUIET_MS = 4000;
const quietTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Reloads what an import changes in the end (packages held, origins) once its messages stop. */
function reloadInstallsOnceQuiet(queryClient: QueryClient, campaignId: string): void {
  clearTimeout(quietTimers.get(campaignId));
  quietTimers.set(
    campaignId,
    setTimeout(() => {
      quietTimers.delete(campaignId);
      void queryClient.invalidateQueries({
        queryKey: campaignKey(campaignId, "imports"),
        predicate: ({ queryKey }) => SETTLED_WITH_IMPORT.has(String(queryKey[campaignKey(campaignId, "imports").length])),
      });
    }, QUIET_MS),
  );
}

/**
 * Exports and imports of a campaign: the settings tab „Daten“ (`/k/<campaign>/einstellungen/daten`,
 * game master and editors) asks the worker for a ZIP file of the whole campaign, shows its progress
 * live and offers it for download for a week, and lists the imports of the last week. An import
 * starts at its content's list (`importRoute`, the drawer at `…/importieren`). A finished export or
 * import this tab asked for is a toast anywhere. A whole campaign is built from an export on the
 * dashboard („Aus Export importieren“, `ImportCampaignDialog`), shown there while it is built.
 * „Inhalte importieren“ in the tab brings every kind of a file at once. The format (fields, example
 * adventure, AI instruction) is `importGuide.json`, shown in the drawer and on `/importformat`.
 */
/** A letter offering a newer version shows whether the campaign still waits for it. */
async function prepareUpdates(letter: LetterSubject, queryClient: QueryClient): Promise<unknown> {
  if (!letter.campaignId) return null;
  const query = contentUpdatesQuery(letter.campaignId);
  await queryClient.invalidateQueries({ queryKey: query.queryKey });
  return queryClient.fetchQuery(query);
}

export const importExportModule = defineFrontendModule({
  name: "import-export",
  routes: {
    // The import format for people and AI, public and prerendered like the FAQ.
    bare: localizedRoutes({ path: "importformat", name: "import-format", component: () => import("./views/ImportFormatView.vue") }),
  },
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
  letters: [{ kind: "CONTENT_UPDATE", prepare: prepareUpdates, component: defineAsyncComponent(() => import("./components/ContentUpdateLetter.vue")) }],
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
    {
      resource: "imports",
      invalidate: async (message, queryClient) => {
        importsChanged.value += 1;
        if (message.campaignId) reloadInstallsOnceQuiet(queryClient, message.campaignId);
        // The account's imports of whole campaigns come without a campaign until it exists.
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: meKey("campaign-imports") }),
          message.campaignId
            ? queryClient.invalidateQueries({
                queryKey: campaignKey(message.campaignId, "imports"),
                predicate: ({ queryKey }) => !SETTLED_WITH_IMPORT.has(String(queryKey[campaignKey(message.campaignId as string, "imports").length])),
              })
            : undefined,
        ]);
      },
    },
  ],
  shell: { surface: defineAsyncComponent(() => import("./components/ImportExportSurface.vue")) },
});

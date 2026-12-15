<script setup lang="ts">
/**
 * Tells once, wherever the person is in the app, that an export this tab asked for is ready (toast
 * with "Herunterladen") or failed, and that an import it started is written (toast with "Ansehen",
 * opening its result) or failed. Listens to realtime `exports`/`imports` of the campaigns it waits
 * for; the tab remembers what it started in its session (`pendingExports`, `pendingImports`). An
 * import whose drawer is open needs no toast: the drawer shows its end. A whole campaign built from
 * an export says so with „Öffnen“ (or that it failed and was deleted again).
 */
import { onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useQueryClient } from "@tanstack/vue-query";

import { toRefSegment } from "@dnd/contracts";
import { campaignHomePath, myCampaignsQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { downloadCampaignExport, listCampaignExports, listCampaignImports, listOwnCampaignImports } from "../api";
import { useExportErrorText } from "../errors";
import {
  exportsChanged,
  forgetPendingExport,
  forgetPendingImport,
  importKindOf,
  importsChanged,
  outcomeCounts,
  pendingExports,
  pendingImports,
  importKindKey,
} from "../model";

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const exportErrorText = useExportErrorText();
const queryClient = useQueryClient();

let checkingExports = false;
let checkingImports = false;
// A change reported while a check runs may come after what that check read: it checks once more.
let exportsAgain = false;
let importsAgain = false;

/** Looks at the campaigns with a pending export once their exports change (and on start). */
async function checkExports(): Promise<void> {
  const pending = pendingExports();
  if (pending.length === 0) return;
  if (checkingExports) {
    exportsAgain = true;
    return;
  }
  checkingExports = true;
  try {
    for (const campaignId of new Set(pending.map((entry) => entry.campaignId))) {
      const rows = await listCampaignExports(campaignId).catch(() => null);
      // Unreachable or no longer allowed: forget nothing yet, the next change asks again.
      if (!rows) continue;
      for (const entry of pending.filter((item) => item.campaignId === campaignId)) {
        const row = rows.find((candidate) => candidate.id === entry.exportId);

        if (!row) forgetPendingExport(entry.exportId);
        else if (row.status === "READY") {
          forgetPendingExport(entry.exportId);
          toast.show(t("import-export.ready.message"), {
            action: {
              label: t("import-export.list.download"),
              run: () =>
                downloadCampaignExport(campaignId, row).catch((error: unknown) =>
                  toast.show(exportErrorText(error), { tone: "danger" }),
                ),
            },
          });
        } else if (row.status === "FAILED") {
          forgetPendingExport(entry.exportId);
          toast.show(t("import-export.ready.failed"), { tone: "danger" });
        }
      }
    }
  } finally {
    checkingExports = false;
    if (exportsAgain) {
      exportsAgain = false;
      void checkExports();
    }
  }
}

/** The content type of an import that builds a whole campaign. */
const CAMPAIGN_IMPORT = "campaign";

/** Imports of whole campaigns this tab confirmed: a toast once the campaign is built (or deleted again). */
async function checkCampaignImports(pending: ReturnType<typeof pendingImports>): Promise<void> {
  if (pending.length === 0) return;
  const rows = await listOwnCampaignImports().catch(() => null);
  // Unreachable: forget nothing yet, the next change asks again.
  if (!rows) return;
  for (const entry of pending) {
    const row = rows.find((candidate) => candidate.id === entry.importId);

    if (!row) {
      forgetPendingImport(entry.importId);
      continue;
    }
    if (row.status !== "DONE" && row.status !== "FAILED") continue;
    forgetPendingImport(entry.importId);
    await queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey });
    const name = row.options?.campaign?.name ?? row.fileName;

    if (row.status === "FAILED") {
      toast.show(t("import-export.campaignImport.failed", { name }), { tone: "danger" });
      continue;
    }
    const failed = (row.result?.files ?? []).reduce((sum, file) => sum + file.failed, 0);

    toast.show(
      failed > 0 ? t("import-export.campaignImport.donePartly", { name, failed }) : t("import-export.campaignImport.done", { name }),
      {
        tone: failed > 0 ? "danger" : "ok",
        action: {
          label: t("import-export.campaignImport.open"),
          // Without the slug: the guard puts the campaign's own in place.
          run: () => router.push(campaignHomePath({ id: entry.campaignId, slug: "", role: "OWNER" })),
        },
      },
    );
  }
}

/** Looks at the campaigns with a pending import once their imports change (and on start). */
async function checkImports(): Promise<void> {
  const pending = pendingImports();
  if (pending.length === 0) return;
  if (checkingImports) {
    importsAgain = true;
    return;
  }
  checkingImports = true;
  try {
    await checkCampaignImports(pending.filter((entry) => entry.contentType === CAMPAIGN_IMPORT));
    for (const campaignId of new Set(pending.filter((entry) => entry.contentType !== CAMPAIGN_IMPORT).map((entry) => entry.campaignId))) {
      const rows = await listCampaignImports(campaignId).catch(() => null);
      // Unreachable or no longer allowed: forget nothing yet, the next change asks again.
      if (!rows) continue;
      for (const entry of pending.filter((item) => item.campaignId === campaignId)) {
        const row = rows.find((candidate) => candidate.id === entry.importId);

        if (!row) {
          forgetPendingImport(entry.importId);
          continue;
        }
        if (row.status !== "DONE" && row.status !== "FAILED") continue;
        forgetPendingImport(entry.importId);
        if (route.query.import === row.id) continue;

        const kind = importKindOf(row.contentType);
        const name = t(importKindKey(row.contentType));
        const counts = outcomeCounts(row);
        const written = (counts.CREATED ?? 0) + (counts.UPDATED ?? 0) + (counts.COPIED ?? 0);
        const open = kind
          ? {
              label: t("import-export.ready.view"),
              run: () =>
                router.push({ name: `${kind.list}-import`, params: { campaign: toRefSegment(campaignId) }, query: { import: row.id } }),
            }
          : undefined;

        if (row.status === "FAILED") toast.show(t("import-export.ready.importFailed", { kind: name }), { tone: "danger", action: open });
        else {
          toast.show(
            (counts.FAILED ?? 0) > 0
              ? t("import-export.ready.importPartly", { kind: name, written, failed: counts.FAILED ?? 0 })
              : t("import-export.ready.importDone", { kind: name, written }),
            { tone: (counts.FAILED ?? 0) > 0 ? "danger" : "ok", action: open },
          );
        }
      }
    }
  } finally {
    checkingImports = false;
    if (importsAgain) {
      importsAgain = false;
      void checkImports();
    }
  }
}

onMounted(() => {
  void checkExports();
  void checkImports();
});
watch(exportsChanged, () => void checkExports());
watch(importsChanged, () => void checkImports());
</script>

<template>
  <span hidden />
</template>

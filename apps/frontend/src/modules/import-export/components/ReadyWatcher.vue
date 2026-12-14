<script setup lang="ts">
/**
 * Tells once, wherever the person is in the app, that an export this tab asked for is ready (toast
 * with "Herunterladen") or failed, and that an import it started is written (toast with "Ansehen",
 * opening its result) or failed. Listens to realtime `exports`/`imports` of the campaigns it waits
 * for; the tab remembers what it started in its session (`pendingExports`, `pendingImports`). An
 * import whose drawer is open needs no toast: the drawer shows its end.
 */
import { onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { toRefSegment } from "@dnd/contracts";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { downloadCampaignExport, listCampaignExports, listCampaignImports } from "../api";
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

let checkingExports = false;
let checkingImports = false;

/** Looks at the campaigns with a pending export once their exports change (and on start). */
async function checkExports(): Promise<void> {
  const pending = pendingExports();
  if (checkingExports || pending.length === 0) return;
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
  }
}

/** Looks at the campaigns with a pending import once their imports change (and on start). */
async function checkImports(): Promise<void> {
  const pending = pendingImports();
  if (checkingImports || pending.length === 0) return;
  checkingImports = true;
  try {
    for (const campaignId of new Set(pending.map((entry) => entry.campaignId))) {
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

<script setup lang="ts">
/**
 * Tells once, wherever the person is in the app, that an export this tab asked for is ready (toast
 * with "Herunterladen") or failed. Listens to realtime `exports` of the campaigns it waits for; the
 * tab remembers what it asked for in its session (`pendingExports`).
 */
import { onMounted, watch } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { downloadCampaignExport, listCampaignExports } from "../api";
import { useExportErrorText } from "../errors";
import { exportsChanged, forgetPendingExport, pendingExports } from "../model";

const { t } = useAppI18n();
const toast = useToast();
const exportErrorText = useExportErrorText();

let checking = false;

/** Looks at the campaigns with a pending export once their exports change (and on start). */
async function check(): Promise<void> {
  const pending = pendingExports();
  if (checking || pending.length === 0) return;
  checking = true;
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
    checking = false;
  }
}

onMounted(() => void check());
watch(exportsChanged, () => void check());
</script>

<template>
  <span hidden />
</template>

<script setup lang="ts">
/**
 * The account's imports of whole campaigns that aren't done or came with problems, on the dashboard: being checked, waiting
 * for a decision („Weiter“ opens the dialog again), being built (with how far the worker got; the
 * campaign itself is on the dashboard as „Wird importiert“), paused after being cut off too often
 * („Weitermachen“ goes on where it stopped), failed (why, and „Verwerfen“) or built
 * with entries left out or noted („Details“, gone with „Ausblenden“ or after a week). A
 * finished build reloads the campaigns, so the new one is writable there at once.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { myCampaignsQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { deleteOwnCampaignImport, type OwnCampaignImport, resumeOwnCampaignImport } from "../api";
import { useImportErrorText } from "../errors";
import { openImportDetails } from "../importDetails";
import { campaignImportStage, importProblems, importProgressShare } from "../model";
import { ownCampaignImportsQuery } from "../queries";

const emit = defineEmits<{ resume: [importId: string] }>();

const { t } = useAppI18n();
const toast = useToast();
const importErrorText = useImportErrorText();
const queryClient = useQueryClient();
const imports = useQuery(ownCampaignImportsQuery);

function problemCount(row: OwnCampaignImport): number {
  const { failed, noted } = importProblems(row);
  return failed.length + noted.length;
}

const shown = computed(() =>
  (imports.data.value ?? [])
    .map((row) => ({ row, stage: campaignImportStage(row) }))
    .filter((item) => item.stage !== "done" || problemCount(item.row) > 0),
);

// A build that ended changes its campaign (writable, or gone again): the dashboard reloads it.
const building = computed(() => (imports.data.value ?? []).filter((row) => row.status === "APPLYING").map((row) => row.id));
watch(building, (now, before) => {
  if ((before ?? []).some((id) => !now.includes(id))) void queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey });
});

const discard = useMutation({ mutationFn: (id: string) => deleteOwnCampaignImport(id) });
const goOn = useMutation({
  mutationFn: (id: string) => resumeOwnCampaignImport(id),
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ownCampaignImportsQuery.queryKey }),
  onError: (error) => toast.show(importErrorText(error), { tone: "danger" }),
});

async function drop(id: string): Promise<void> {
  try {
    await discard.mutateAsync(id);
    await queryClient.invalidateQueries({ queryKey: ownCampaignImportsQuery.queryKey });
  } catch (error) {
    toast.show(importErrorText(error), { tone: "danger" });
  }
}
</script>

<template>
  <section
    v-if="shown.length > 0"
    class="card mb-6 p-4"
    :aria-label="t('import-export.campaignImport.cardTitle')"
  >
    <h2 class="mb-3 flex items-center gap-2 text-[1.125rem]">
      <Icon
        name="aktion-import"
        :size="20"
      />{{ t("import-export.campaignImport.cardTitle") }}
    </h2>
    <ul class="flex flex-col gap-3">
      <li
        v-for="{ row, stage } in shown"
        :key="row.id"
        class="flex flex-wrap items-center gap-3 border-t border-line pt-3 first:border-t-0 first:pt-0"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold">
            {{ row.options?.campaign?.name ?? row.preview?.campaign?.name ?? row.fileName }}
          </p>
          <p
            class="meta"
            :class="stage === 'failed' ? 'text-danger' : ''"
          >
            <template v-if="stage === 'failed'">
              <!-- i18n-dynamic: import-export.import.failure.* -->
              {{ t(`import-export.import.failure.${row.failure ?? "unexpected"}` as never) }}
            </template>
            <template v-else-if="stage === 'done'">
              {{ t("import-export.details.summary", { failed: importProblems(row).failed.length, noted: importProblems(row).noted.length }) }}
            </template>
            <template v-else>
              <!-- i18n-dynamic: import-export.campaignImport.stages.* -->
              {{ t(`import-export.campaignImport.stages.${stage}`) }}
            </template>
          </p>
          <div
            v-if="stage === 'build'"
            class="mt-2 h-2 w-full overflow-hidden rounded-full bg-parchment-sunk"
            role="progressbar"
            :aria-valuenow="Math.round(importProgressShare(row) * 100)"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="t('import-export.campaignImport.stages.build')"
          >
            <div
              class="h-full rounded-full bg-gold transition-[width]"
              :style="{ width: `${importProgressShare(row) * 100}%` }"
            />
          </div>
        </div>
        <BaseButton
          v-if="stage === 'decide' || stage === 'check'"
          size="sm"
          icon="aktion-ansehen"
          data-track="import-export.campaignImport.resume"
          @click="emit('resume', row.id)"
        >
          {{ t("import-export.campaignImport.resume") }}
        </BaseButton>
        <BaseButton
          v-if="stage === 'paused'"
          size="sm"
          icon="ui-play"
          :loading="goOn.isPending.value && goOn.variables.value === row.id"
          :disabled="discard.isPending.value"
          data-track="import-export.campaignImport.goOn"
          @click="goOn.mutate(row.id)"
        >
          {{ t("import-export.import.resume") }}
        </BaseButton>
        <BaseButton
          v-if="stage === 'done'"
          size="sm"
          icon="aktion-ansehen"
          data-track="import-export.campaignImport.details"
          @click="openImportDetails(row)"
        >
          {{ t("import-export.ready.details") }}
        </BaseButton>
        <BaseButton
          v-if="stage === 'decide' || stage === 'paused' || stage === 'failed' || stage === 'upload' || stage === 'done'"
          size="sm"
          :icon="stage === 'done' ? 'aktion-schliessen' : 'aktion-loeschen'"
          :loading="discard.isPending.value && discard.variables.value === row.id"
          :disabled="goOn.isPending.value || (discard.isPending.value && discard.variables.value !== row.id)"
          data-track="import-export.campaignImport.discard"
          @click="drop(row.id)"
        >
          {{ stage === "done" ? t("import-export.details.hide") : t("import-export.import.discard") }}
        </BaseButton>
      </li>
    </ul>
  </section>
</template>

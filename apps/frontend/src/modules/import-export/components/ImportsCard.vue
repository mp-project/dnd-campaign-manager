<script setup lang="ts">
/**
 * The campaign's imports of the last week in the settings tab „Daten“: kind, file, when and by whom,
 * status with progress or result; each opens in its list's drawer (where a checked one is confirmed
 * and a written one shows its result); one not under way can be deleted (a checked one is dropped,
 * a written one only leaves the list). Imports themselves start at the content's list.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";
import { membersQuery } from "@/modules/campaign-memberships/queries";

import { type CampaignImport, deleteCampaignImport } from "../api";
import { useImportErrorText } from "../errors";
import { forgetPendingImport, importKindOf, importRouteName, importUnderWay, outcomeCounts, importKindKey, OFFICIAL_IMPORT } from "../model";
import { campaignImportsQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const route = useRoute();
const { can, isAdministrator } = useCan();
const errorText = useErrorText();
const importErrorText = useImportErrorText();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
/** Starting an import of several kinds, like the lists' „Importieren …“: game master and editors of a writable campaign. */
const canImport = computed(() => can("importExport.import") && !!campaign.value && !campaign.value.readOnly);
/**
 * Bringing a dataset into official content: administrators in a workbench or the official library
 * (a library the viewer doesn't own; the API refuses any other).
 */
const canBringDataset = computed(
  () =>
    canImport.value &&
    isAdministrator.value &&
    (campaign.value?.kind === "WORKBENCH" || (campaign.value?.kind === "LIBRARY" && campaign.value.isOwner === false)),
);
const imports = useCampaignQuery(campaignId, campaignImportsQuery);
const members = useCampaignQuery(campaignId, membersQuery);
const asking = ref<CampaignImport | null>(null);

const nameOf = (userId: string | null) =>
  members.data.value?.data.find((member) => member.userId === userId)?.displayName ?? t("import-export.list.someone");

const remove = useMutation({
  mutationFn: (row: CampaignImport) => deleteCampaignImport(campaignId.value as string, row.id),
  onSuccess: (_, row) => {
    asking.value = null;
    forgetPendingImport(row.id);
    toast.show(t("import-export.imports.deleted"));
    if (campaignId.value) void queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "imports") });
  },
  onError: (error) => {
    asking.value = null;
    toast.show(importErrorText(error), { tone: "danger" });
  },
});

/** The official content has no file: its name stands in the title, the line names when and by whom. */
const isOfficial = (row: CampaignImport) => row.contentType === OFFICIAL_IMPORT;

/** The line below an import's file: its kind, when, by whom, its size (current official content has no file). */
function facts(row: CampaignImport): string {
  const when = [format.date(row.createdAt, "dateTime"), nameOf(row.requestedBy)];
  return (isOfficial(row) ? when : [t(importKindKey(row.contentType)), ...when, ...(row.sizeBytes > 1 ? [format.bytes(row.sizeBytes)] : [])]).join(" · ");
}

/** What came of a written import, in short. */
function resultLine(row: CampaignImport): string {
  const counts = outcomeCounts(row);
  const written = (counts.CREATED ?? 0) + (counts.UPDATED ?? 0) + (counts.COPIED ?? 0);

  return (counts.FAILED ?? 0) > 0
    ? t("import-export.imports.resultFailed", { written, skipped: counts.SKIPPED ?? 0, failed: counts.FAILED ?? 0 })
    : t("import-export.imports.result", { written, skipped: counts.SKIPPED ?? 0 });
}

function openTo(row: CampaignImport) {
  const kind = importKindOf(row.contentType);
  return kind ? { name: importRouteName(kind), params: route.params, query: { import: row.id } } : undefined;
}
</script>

<template>
  <SectionCard
    :title="t('import-export.imports.title')"
    :subtitle="t('import-export.imports.subtitle')"
    icon="aktion-import"
    class="mt-4 md:mt-5"
  >
    <template
      v-if="canImport"
      #header-actions
    >
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="canBringDataset"
          size="sm"
          icon="nav-regelwerk"
          :to="{ name: 'campaign-settings-data-dataset', params: route.params }"
          data-track="import-export.import.dataset"
        >
          {{ t("import-export.dataset.start") }}
        </BaseButton>
        <BaseButton
          size="sm"
          icon="aktion-import"
          :to="{ name: 'campaign-settings-data-import', params: route.params }"
          data-track="import-export.import.mixed"
        >
          {{ t("import-export.imports.startMixed") }}
        </BaseButton>
      </div>
    </template>
    <p
      v-if="canImport"
      class="meta mb-3"
    >
      {{ t("import-export.imports.startMixedHint") }}
    </p>
    <p
      v-if="canBringDataset"
      class="meta mb-3"
    >
      {{ t("import-export.dataset.hint") }}
    </p>
    <SkeletonSwitch :loading="imports.isPending.value">
      <template #skeleton>
        <ListSkeleton :rows="2" />
      </template>
      <InfoNote
        v-if="imports.isError.value"
        tone="danger"
      >
        {{ errorText(imports.error.value) }}
      </InfoNote>
      <EmptyState
        v-else-if="!imports.data.value?.length"
        icon="aktion-import"
        :text="t('import-export.imports.empty')"
        compact
      />
      <ul
        v-else
        class="flex flex-col divide-y divide-line"
      >
        <li
          v-for="row in imports.data.value"
          :key="row.id"
          class="flex flex-wrap items-start gap-3 py-3"
        >
          <Icon
            :name="isOfficial(row) ? 'nav-regelwerk' : (importKindOf(row.contentType)?.icon ?? 'ui-file')"
            :size="24"
            class="mt-0.5 shrink-0"
          />
          <div class="min-w-0 flex-1 basis-60">
            <p class="font-semibold break-all text-heading">
              {{ isOfficial(row) ? t(importKindKey(row.contentType)) : row.fileName }}
            </p>
            <p class="meta">
              {{ facts(row) }}
            </p>
            <p
              v-if="row.status === 'APPLYING'"
              class="meta mt-1"
            >
              {{ t("import-export.import.progress", { done: row.progress.done, total: row.progress.total }) }}
            </p>
            <p
              v-else-if="row.status === 'DONE'"
              class="meta mt-1"
            >
              {{ resultLine(row) }}
            </p>
          </div>
          <div class="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
            <StatusBadge :status="row.status" />
            <BaseButton
              v-if="openTo(row)"
              :to="openTo(row)"
              icon="aktion-ansehen"
              data-track="import-export.imports.open"
            >
              {{ row.status === "CHECKED" || row.status === "PAUSED" ? t("import-export.imports.continue") : t("import-export.imports.open") }}
            </BaseButton>
            <span v-if="!importUnderWay(row)">
              <DropdownMenu
                :label="t('import-export.imports.actions')"
                :items="[{ label: t('common.actions.delete'), icon: 'aktion-loeschen', danger: true, action: () => (asking = row) }]"
              />
            </span>
          </div>
        </li>
      </ul>
    </SkeletonSwitch>
  </SectionCard>

  <ModalDialog
    :model-value="asking !== null"
    :title="t('import-export.imports.deleteTitle')"
    :busy="remove.isPending.value"
    @update:model-value="(open: boolean) => !open && (asking = null)"
  >
    <p>{{ t(asking?.status === "DONE" || asking?.status === "FAILED" ? "import-export.imports.deleteDone" : "import-export.imports.deleteOpen", { name: asking?.fileName ?? "" }) }}</p>
    <template #footer>
      <BaseButton
        :disabled="remove.isPending.value"
        @click="asking = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="aktion-loeschen"
        :loading="remove.isPending.value"
        @click="asking && remove.mutate(asking)"
      >
        {{ t("common.actions.delete") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

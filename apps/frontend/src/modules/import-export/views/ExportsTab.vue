<script setup lang="ts">
/**
 * Settings › Daten (game master and editors): one export of the whole campaign as ZIP file, with or
 * without its pictures and music, what it would hold now, and the exports of the last week with
 * their progress (live over realtime), download, retry and delete; below, the imports of the last
 * week (`ImportsCard`) after the packages the campaign holds with their updates (`ContentUpdatesCard`) with „Inhalte importieren“ (every kind of a file, drawer over the tab); imports of one
 * kind start at the content's list. The owner publishes the whole campaign in the marketplace or saves it in their library from here.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import DropdownMenu from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import { usePublishAction } from "@/modules/marketplace/publishAction";

import { type CampaignExport, createCampaignExport, deleteCampaignExport, downloadCampaignExport } from "../api";
import ContentUpdatesCard from "../components/ContentUpdatesCard.vue";
import ImportsCard from "../components/ImportsCard.vue";
import { useExportErrorText } from "../errors";
import { areaCount, EXPORT_AREAS, isUnderWay, progressShare, rememberPendingExport } from "../model";
import { openTranslationFile } from "../translationFileRequest";
import { campaignExportPreviewQuery, campaignExportsQuery } from "../queries";

// i18n-dynamic: import-export.areas.*
// i18n-dynamic: import-export.files.*
// i18n-dynamic: import-export.failure.*
const { t } = useAppI18n();
const publishAction = usePublishAction();
const format = useFormat();
const toast = useToast();
const errorText = useErrorText();
const exportErrorText = useExportErrorText();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const exportsList = useCampaignQuery(campaignId, campaignExportsQuery);
const preview = useCampaignQuery(campaignId, campaignExportPreviewQuery);
const members = useCampaignQuery(campaignId, membersQuery);
const includeMedia = ref(true);
const downloading = ref<string | null>(null);
const asking = ref<CampaignExport | null>(null);

const underWay = computed(() => exportsList.data.value?.some(isUnderWay) ?? false);
const nameOf = (userId: string | null) =>
  members.data.value?.data.find((member) => member.userId === userId)?.displayName ?? t("import-export.list.someone");

/** Each area with its number and the files behind it, as the overview shows them. */
const areas = computed(() => {
  const counts = preview.data.value?.counts ?? {};

  return EXPORT_AREAS.map((area) => ({
    ...area,
    count: areaCount(area, counts),
    detail: format.list(
      area.files.filter((file) => (counts[file] ?? 0) > 0).map((file) => t(`import-export.files.${file}`, counts[file] ?? 0)),
    ),
  }));
});
const mediaLine = computed(() => {
  const data = preview.data.value;

  return data ? t("import-export.export.mediaSize", { count: data.mediaFiles, size: format.bytes(data.mediaBytes) }) : "";
});

const reload = () => campaignId.value && queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "exports") });

const create = useMutation({
  mutationFn: (withMedia: boolean) => createCampaignExport(campaignId.value as string, withMedia),
  onSuccess: (row) => {
    rememberPendingExport({ campaignId: campaignId.value as string, exportId: row.id });
    void reload();
  },
  onError: (error) => toast.show(exportErrorText(error), { tone: "danger" }),
});

const remove = useMutation({
  mutationFn: (row: CampaignExport) => deleteCampaignExport(campaignId.value as string, row.id),
  onSuccess: () => {
    asking.value = null;
    toast.show(t("import-export.list.deleted"));
    void reload();
  },
  onError: (error) => {
    asking.value = null;
    toast.show(exportErrorText(error), { tone: "danger" });
  },
});

async function download(row: CampaignExport): Promise<void> {
  if (!campaignId.value) return;
  downloading.value = row.id;
  try {
    await downloadCampaignExport(campaignId.value, row);
  } catch (error) {
    toast.show(exportErrorText(error), { tone: "danger" });
  } finally {
    downloading.value = null;
  }
}

const FAILURES = ["storage", "unexpected", "stale"] as const;

/** Text of why an export failed; an unknown reason reads like an unexpected one. */
function failureKey(row: CampaignExport) {
  const known = FAILURES.find((failure) => failure === row.failure) ?? "unexpected";
  return `import-export.failure.${known}` as const;
}

/** The line below an export's name: when, by whom, with or without media, its size. */
function facts(row: CampaignExport): string {
  return [
    format.date(row.createdAt, "dateTime"),
    nameOf(row.requestedBy),
    t(row.includeMedia ? "import-export.list.withMedia" : "import-export.list.withoutMedia"),
    ...(row.sizeBytes !== null ? [format.bytes(row.sizeBytes)] : []),
  ].join(" · ");
}
</script>

<template>
  <div class="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-5">
    <SectionCard
      :title="t('import-export.export.title')"
      icon="aktion-export"
    >
      <p class="text-ink-2">
        {{ t("import-export.export.intro") }}
      </p>
      <CheckBox
        v-model="includeMedia"
        :label="t('import-export.export.includeMedia')"
        :description="preview.data.value ? `${t('import-export.export.includeMediaHint')} (${mediaLine})` : t('import-export.export.includeMediaHint')"
        class="mt-3"
      />
      <BaseButton
        variant="primary"
        icon="aktion-export"
        block
        class="mt-4"
        :loading="create.isPending.value"
        :disabled="underWay"
        data-track="import-export.export"
        @click="create.mutate(includeMedia)"
      >
        {{ t("import-export.export.start") }}
      </BaseButton>
      <p
        v-if="underWay"
        class="meta mt-2"
      >
        {{ t("import-export.export.underWay") }}
      </p>
      <InfoNote class="mt-4">
        {{ t("import-export.export.importsHint") }}
      </InfoNote>
    </SectionCard>

    <SectionCard
      :title="t('import-export.overview.title')"
      icon="orig-truhe"
    >
      <SkeletonSwitch :loading="preview.isPending.value">
        <template #skeleton>
          <Skeleton
            v-for="index in 5"
            :key="index"
            variant="block"
            class="mb-2 h-14"
          />
        </template>
        <InfoNote
          v-if="preview.isError.value"
          tone="danger"
        >
          {{ errorText(preview.error.value) }}
        </InfoNote>
        <template v-else>
          <ul class="flex flex-col gap-2">
            <li
              v-for="area in areas"
              :key="area.id"
              class="flex items-center gap-3 rounded-control border border-line bg-parchment-card px-3 py-2.5"
            >
              <Icon
                :name="area.icon"
                :size="24"
                class="shrink-0"
              />
              <div class="min-w-0 flex-1">
                <p class="font-semibold">
                  {{ t(`import-export.areas.${area.id}`) }}
                  <span class="num ms-1 text-ink-2">{{ area.count }}</span>
                </p>
                <p class="meta">
                  {{ area.detail || t("import-export.overview.empty") }}
                </p>
              </div>
            </li>
            <li
              class="flex items-center gap-3 rounded-control border border-line bg-parchment-card px-3 py-2.5"
              :class="!includeMedia && 'opacity-60'"
            >
              <Icon
                name="nav-musik-sounds"
                :size="24"
                class="shrink-0"
              />
              <div class="min-w-0 flex-1">
                <p class="font-semibold">
                  {{ t("import-export.areas.media") }}
                </p>
                <p class="meta">
                  {{ includeMedia ? mediaLine : t("import-export.overview.mediaLeftOut") }}
                </p>
              </div>
            </li>
          </ul>
          <p class="meta mt-3">
            {{ t("import-export.overview.notIncluded") }}
          </p>
        </template>
      </SkeletonSwitch>
    </SectionCard>
  </div>

  <SectionCard
    :title="t('import-export.list.title')"
    :subtitle="t('import-export.list.subtitle')"
    icon="ui-database"
    class="mt-4 md:mt-5"
  >
    <SkeletonSwitch :loading="exportsList.isPending.value">
      <template #skeleton>
        <ListSkeleton :rows="2" />
      </template>
      <InfoNote
        v-if="exportsList.isError.value"
        tone="danger"
      >
        {{ errorText(exportsList.error.value) }}
      </InfoNote>
      <EmptyState
        v-else-if="!exportsList.data.value?.length"
        icon="orig-truhe"
        :text="t('import-export.list.empty')"
        compact
      />
      <ul
        v-else
        class="flex flex-col divide-y divide-line"
      >
        <li
          v-for="row in exportsList.data.value"
          :key="row.id"
          class="flex flex-wrap items-start gap-3 py-3"
        >
          <Icon
            name="ui-file"
            :size="24"
            class="mt-0.5 shrink-0"
          />
          <div class="min-w-0 flex-1 basis-60">
            <p class="font-semibold break-all text-heading">
              {{ row.fileName }}
            </p>
            <p class="meta">
              {{ facts(row) }}
            </p>
            <template v-if="isUnderWay(row)">
              <div
                class="mt-2 h-2 w-full max-w-sm overflow-hidden rounded-full bg-parchment-sunk"
                role="progressbar"
                :aria-valuenow="Math.round(progressShare(row) * 100)"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="t('import-export.list.progress')"
              >
                <div
                  class="h-full rounded-full bg-gold transition-[width]"
                  :style="{ width: `${progressShare(row) * 100}%` }"
                />
              </div>
              <p class="meta mt-1">
                {{ row.progress.total > 0 ? t("import-export.list.steps", { done: row.progress.done, total: row.progress.total }) : t("import-export.list.waiting") }}
              </p>
            </template>
            <p
              v-else-if="row.status === 'FAILED'"
              class="mt-1 text-[0.9375rem] text-danger"
            >
              {{ t(failureKey(row)) }}
            </p>
            <p
              v-else-if="row.expiresAt"
              class="meta mt-1"
            >
              {{ t("import-export.list.until", { date: format.date(row.expiresAt, "dateTime") }) }}
            </p>
          </div>
          <div class="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
            <StatusBadge :status="row.status" />
            <BaseButton
              v-if="row.status === 'READY'"
              icon="ui-download"
              :loading="downloading === row.id"
              data-track="import-export.download"
              @click="download(row)"
            >
              {{ t("import-export.list.download") }}
            </BaseButton>
            <BaseButton
              v-else-if="row.status === 'FAILED'"
              icon="ui-refresh"
              :loading="create.isPending.value"
              :disabled="underWay"
              @click="create.mutate(row.includeMedia)"
            >
              {{ t("import-export.list.retry") }}
            </BaseButton>
            <span v-if="!isUnderWay(row)">
              <DropdownMenu
                :label="t('import-export.list.actions')"
                :items="[{ label: t('common.actions.delete'), icon: 'aktion-loeschen', danger: true, action: () => (asking = row) }]"
              />
            </span>
          </div>
        </li>
      </ul>
    </SkeletonSwitch>
  </SectionCard>

  <SectionCard
    v-if="campaign && !campaign.readOnly"
    class="mt-4 md:mt-5"
    :title="t('import-export.translations.title')"
    icon="ui-globe"
  >
    <p class="text-ink-2">
      {{ t("import-export.translations.cardIntro") }}
    </p>
    <div class="mt-3 flex flex-wrap gap-2">
      <BaseButton
        icon="aktion-export"
        data-track="content.translation.file.export"
        @click="openTranslationFile({ campaignId: campaign.id, mode: 'export' })"
      >
        {{ t("import-export.translations.menuExport") }}
      </BaseButton>
      <BaseButton
        icon="aktion-import"
        data-track="content.translation.file.import"
        @click="openTranslationFile({ campaignId: campaign.id, mode: 'import' })"
      >
        {{ t("import-export.translations.menuImport") }}
      </BaseButton>
    </div>
  </SectionCard>

  <ContentUpdatesCard />
  <ImportsCard />
  <SectionCard
    v-if="publishAction.available()"
    class="mt-4 md:mt-5"
    :title="t('marketplace.publish.campaignAction')"
    icon="nav-marketplace"
  >
    <p class="text-ink-2">
      {{ t("marketplace.publish.campaignActionHint") }}
    </p>
    <div class="mt-3 flex flex-wrap gap-2">
      <BaseButton
        icon="nav-marketplace"
        :to="publishAction.target({ art: 'CAMPAIGN' })"
        data-track="marketplace.publish.campaign"
      >
        {{ t("marketplace.publish.open") }}
      </BaseButton>
      <BaseButton
        v-if="campaign?.kind !== 'WORKBENCH' && campaign?.kind !== 'OFFICIAL' && !(campaign?.kind === 'LIBRARY' && !campaign.isOwner)"
        icon="nav-bibliothek"
        :to="publishAction.target({ art: 'CAMPAIGN' }, 'library-save')"
        data-track="marketplace.library.campaign"
      >
        {{ t("marketplace.library.open") }}
      </BaseButton>
    </div>
  </SectionCard>
  <RouterView :key="$route.fullPath" />

  <ModalDialog
    :model-value="asking !== null"
    :title="t('import-export.delete.title')"
    :busy="remove.isPending.value"
    @update:model-value="(open: boolean) => !open && (asking = null)"
  >
    <p>{{ t("import-export.delete.text", { name: asking?.fileName ?? "" }) }}</p>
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

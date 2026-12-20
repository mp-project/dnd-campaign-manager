<script setup lang="ts">
/**
 * „Pakete und Updates“ in settings › Daten: every package the campaign took over (the official
 * content of its ruleset, marketplace packages) with the version it holds and a newer one when
 * there is one, its note and date. „Aktualisieren“ starts the update's import, which opens in the
 * tab's drawer to be checked like a file: what changed in the package, what changed here, and
 * what to take over. A campaign holding no official content (created without it) is offered to
 * take it over („Offizielle Inhalte übernehmen“, the same way), one holding it to load what is
 * missing; a workbench is its source and isn't.
 * Content copied from the account's library whose library content changed since offers „Aus
 * Bibliothek aktualisieren“: the library entry is saved anew, then its update opens the same way.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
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
import { useLibraryCopy } from "@/modules/marketplace/libraryCopy";

import { type CampaignImport, type ContentInstall, startContentUpdate } from "../api";
import { useImportErrorText } from "../errors";
import { useOfficialContent } from "../importEntry";
import { sourceIcon } from "../originText";
import { contentUpdatesQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { can } = useCan();
const errorText = useErrorText();
const importErrorText = useImportErrorText();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();

const libraryCopy = useLibraryCopy();
const canUpdate = computed(() => can("importExport.import") && !!campaign.value && !campaign.value.readOnly);
const installs = useCampaignQuery(campaignId, contentUpdatesQuery);

function hasUpdate(install: ContentInstall): boolean {
  return install.available !== null && install.available.versionId !== install.installed?.versionId;
}

const sorted = computed(() =>
  [...(installs.data.value ?? [])].sort(
    (a, b) => Number(hasUpdate(b)) - Number(hasUpdate(a)) || Number(b.source.kind === "OFFICIAL") - Number(a.source.kind === "OFFICIAL") || a.source.title.localeCompare(b.source.title),
  ),
);

function openImport(row: CampaignImport): void {
  void queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value as string, "imports") });
  void router.push({ name: "campaign-settings-data-import", params: route.params, query: { import: row.id } });
}

const start = useMutation({
  mutationFn: (install: ContentInstall) => startContentUpdate(campaignId.value as string, install.id),
  onSuccess: openImport,
  onError: (error) => toast.show(importErrorText(error), { tone: "danger" }),
});

const offerOfficial = computed(
  () => canUpdate.value && campaign.value?.kind !== "WORKBENCH" && !!installs.data.value && !installs.data.value.some((install) => install.source.kind === "OFFICIAL"),
);
const takeOver = useOfficialContent();

function titleOf(install: ContentInstall): string {
  if (install.source.kind === "OFFICIAL") return t("import-export.updates.official", { name: install.source.title });
  if (install.source.library) return t("import-export.updates.library", { name: install.source.title });
  return install.source.official ? t("import-export.updates.officialPackage", { name: install.source.title }) : install.source.title;
}
</script>

<template>
  <SectionCard
    :title="t('import-export.updates.title')"
    :subtitle="t('import-export.updates.subtitle')"
    icon="ui-refresh"
    class="mt-4 md:mt-5"
  >
    <SkeletonSwitch :loading="installs.isPending.value">
      <template #skeleton>
        <ListSkeleton :rows="2" />
      </template>
      <InfoNote
        v-if="installs.isError.value"
        tone="danger"
      >
        {{ errorText(installs.error.value) }}
      </InfoNote>
      <template v-else>
        <div
          v-if="offerOfficial"
          class="mb-3 flex flex-wrap items-start gap-3 rounded-card border border-line bg-parchment-card px-3 py-2.5"
        >
          <Icon
            name="nav-regelwerk"
            :size="24"
            class="mt-0.5 shrink-0 text-earth"
          />
          <div class="min-w-0 flex-1 basis-56">
            <p class="font-semibold text-heading">
              {{ t("import-export.updates.takeOverTitle") }}
            </p>
            <p class="meta">
              {{ t("import-export.updates.takeOverText") }}
            </p>
          </div>
          <BaseButton
            size="sm"
            icon="aktion-import"
            :loading="takeOver.isPending.value"
            data-track="import-export.updates.takeOverOfficial"
            @click="takeOver.mutate(undefined)"
          >
            {{ t("import-export.updates.takeOver") }}
          </BaseButton>
        </div>
        <p
          v-if="sorted.length === 0"
          class="meta"
        >
          {{ t("import-export.updates.empty") }}
        </p>
        <ul
          v-else
          class="divide-y divide-line rounded-card border border-line bg-parchment-card"
        >
          <li
            v-for="install in sorted"
            :key="install.id"
            class="flex flex-wrap items-start gap-3 px-3 py-2.5"
          >
            <Icon
              :name="sourceIcon(install.source)"
              :size="24"
              class="mt-0.5 shrink-0 text-earth"
            />
            <div class="min-w-0 flex-1 basis-56">
              <p class="font-semibold break-words text-heading">
                {{ titleOf(install) }}
              </p>
              <p class="meta">
                {{
                  install.installed
                    ? t("import-export.updates.installed", { version: install.installed.label, date: format.date(install.updatedAt, "date") })
                    : t("import-export.updates.installedWithout", { date: format.date(install.updatedAt, "date") })
                }}
              </p>
              <template v-if="hasUpdate(install) && install.available">
                <p class="mt-1 text-[0.9375rem]">
                  {{ t("import-export.updates.available", { version: install.available.label, date: format.date(install.available.releasedAt, "date") }) }}
                </p>
                <p
                  v-if="install.available.note"
                  class="mt-0.5 text-[0.875rem] whitespace-pre-line text-ink-2"
                >
                  {{ install.available.note }}
                </p>
              </template>
            </div>
            <div class="flex shrink-0 flex-col items-end gap-1.5">
              <template v-if="hasUpdate(install)">
                <Badge
                  tone="info"
                  icon="ui-refresh"
                >
                  {{ t("import-export.updates.newVersion") }}
                </Badge>
                <BaseButton
                  v-if="canUpdate"
                  size="sm"
                  icon="ui-refresh"
                  :loading="start.isPending.value && start.variables.value?.id === install.id"
                  :disabled="start.isPending.value && start.variables.value?.id !== install.id"
                  data-track="import-export.updates.start"
                  @click="start.mutate(install)"
                >
                  {{ t("import-export.updates.update") }}
                </BaseButton>
              </template>
              <template v-else-if="install.libraryChanged">
                <Badge
                  tone="info"
                  icon="nav-bibliothek"
                >
                  {{ t("import-export.updates.libraryChanged") }}
                </Badge>
                <BaseButton
                  v-if="canUpdate && campaign"
                  size="sm"
                  icon="ui-refresh"
                  :loading="libraryCopy.copy.isPending"
                  data-track="import-export.updates.fromLibrary"
                  @click="libraryCopy.copy.mutate({ campaign, packageId: install.source.id })"
                >
                  {{ t("import-export.updates.fromLibrary") }}
                </BaseButton>
              </template>
              <Badge
                v-else
                tone="ok"
                icon="ui-check"
              >
                {{ t("import-export.updates.current") }}
              </Badge>
              <BaseButton
                v-if="canUpdate && install.source.kind === 'OFFICIAL' && !hasUpdate(install)"
                size="sm"
                icon="aktion-import"
                :loading="takeOver.isPending.value"
                data-track="import-export.updates.takeMissing"
                @click="takeOver.mutate(undefined)"
              >
                {{ t("import-export.updates.takeMissing") }}
              </BaseButton>
            </div>
          </li>
        </ul>
      </template>
    </SkeletonSwitch>
  </SectionCard>
</template>

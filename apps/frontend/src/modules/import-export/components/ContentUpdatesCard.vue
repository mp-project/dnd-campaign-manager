<script setup lang="ts">
/**
 * „Pakete und Updates“ in settings › Daten: every package the campaign took over (the official
 * content of its ruleset, marketplace packages) with the version it holds and a newer one when
 * there is one, its note and date. „Aktualisieren“ starts the update's import, which opens in the
 * tab's drawer to be checked like a file: what changed in the package, what changed here, and
 * what to take over.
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

import { type ContentInstall, startContentUpdate } from "../api";
import { useImportErrorText } from "../errors";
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

const start = useMutation({
  mutationFn: (install: ContentInstall) => startContentUpdate(campaignId.value as string, install.id),
  onSuccess: (row) => {
    void queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value as string, "imports") });
    void router.push({ name: "campaign-settings-data-import", params: route.params, query: { import: row.id } });
  },
  onError: (error) => toast.show(importErrorText(error), { tone: "danger" }),
});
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
      <p
        v-else-if="sorted.length === 0"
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
              {{
                install.source.kind === "OFFICIAL"
                  ? t("import-export.updates.official", { name: install.source.title })
                  : install.source.library
                    ? t("import-export.updates.library", { name: install.source.title })
                    : install.source.title
              }}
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
            <Badge
              v-else
              tone="ok"
              icon="ui-check"
            >
              {{ t("import-export.updates.current") }}
            </Badge>
          </div>
        </li>
      </ul>
    </SkeletonSwitch>
  </SectionCard>
</template>

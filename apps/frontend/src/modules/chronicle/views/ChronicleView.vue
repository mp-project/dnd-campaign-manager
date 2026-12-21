<script setup lang="ts">
/**
 * Spiel › Chronik (`/k/<campaign>/chronik` for game master and editors, `…/spiel/chronik` for
 * players): what happened in the campaign, newest first, under a heading per session. Filters by
 * kind (character values left out unless asked) and open threads, a search over written entries;
 * game master and editors write entries ("Eintrag schreiben") and change, resolve or delete them.
 * Players read the entries shown to them whose content they read.
 */
import { computed, ref, useTemplateRef } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useSettledTerm } from "@/core/search/settledTerm";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import type { ChronicleFilter, ChronicleKind } from "../api";
import ChronicleEntries from "../components/ChronicleEntries.vue";
import { CHRONICLE_KINDS, KINDS_SHOWN_BY_DEFAULT } from "../model";
import { chronicleQuery } from "../queries";

// i18n-dynamic: chronicle.kinds.*
const { t } = useAppI18n();
const { can, isGameMaster } = useCan();
const { campaign, campaignId } = useCurrentCampaign();

const writable = computed(() => !campaign.value?.readOnly && can("chronicle.write"));
const full = computed(() => can("chronicle.write"));

const term = ref("");
const search = useSettledTerm(term);
const active = ref<Record<string, string[]>>({});
const filters = computed(() => [
  {
    key: "kind",
    label: t("chronicle.filter.kind"),
    options: CHRONICLE_KINDS.map(({ kind }) => ({ value: kind, label: t(`chronicle.kinds.${kind}` as never) })),
  },
  {
    key: "show",
    label: t("chronicle.filter.show"),
    options: [
      { value: "threads", label: t("chronicle.filter.threads") },
      { value: "characterValues", label: t("chronicle.filter.characterValues") },
    ],
  },
]);
const shown = computed(() => active.value.show ?? []);
/** Kinds chosen, else every kind but character values unless asked for. */
const kinds = computed<ChronicleKind[] | undefined>(() => {
  const chosen = (active.value.kind ?? []) as ChronicleKind[];
  if (chosen.length) return chosen;
  return shown.value.includes("characterValues") ? undefined : [...KINDS_SHOWN_BY_DEFAULT];
});
const filter = computed<ChronicleFilter>(() => ({
  ...(kinds.value ? { kind: kinds.value } : {}),
  ...(shown.value.includes("threads") ? { openThreads: true } : {}),
  ...(search.value ? { q: search.value } : {}),
}));
const filtered = computed(() => !!search.value || (active.value.kind ?? []).length > 0 || shown.value.includes("threads"));
const characterValuesHidden = computed(() => !(active.value.kind ?? []).length && !shown.value.includes("characterValues"));
function showCharacterValues(): void {
  active.value = { ...active.value, show: [...shown.value, "characterValues"] };
}

const chronicle = useCampaignInfiniteQuery(campaignId, (id) => chronicleQuery(id, filter.value));
const entries = computed(() => chronicle.data.value?.pages.flatMap((page) => page.data) ?? []);
const list = useTemplateRef<InstanceType<typeof ChronicleEntries>>("list");

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("chronicle.title") },
]);
</script>

<template>
  <ListPageHeader
    :title="t('chronicle.title')"
    icon="ui-hourglass"
    :subtitle="full || isGameMaster ? t('chronicle.subtitle') : t('chronicle.playerSubtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable ? t('chronicle.create') : undefined"
    @create="list?.openNew()"
  />
  <CampaignReadOnlyNote class="mb-4" />

  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    :placeholder="t('chronicle.search.placeholder')"
    :filters="filters"
  />
  <SkeletonSwitch :loading="chronicle.isPending.value">
    <template #skeleton>
      <div class="grid gap-3">
        <Skeleton shape="heading" />
        <Skeleton
          shape="text"
          :lines="6"
        />
      </div>
    </template>
    <InfoNote
      v-if="chronicle.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(chronicle.error.value)) }}
    </InfoNote>
    <template v-else>
      <ResultBar
        :text="t('chronicle.entries', entries.length, { count: entries.length })"
        :views="false"
      >
        <template v-if="characterValuesHidden">
          <span class="text-[0.875rem] text-ink-2">{{ t("chronicle.characterValuesHidden") }}</span>
          <BaseButton
            size="sm"
            variant="ghost"
            @click="showCharacterValues"
          >
            {{ t("chronicle.showCharacterValues") }}
          </BaseButton>
        </template>
      </ResultBar>
      <ChronicleEntries
        v-if="campaignId"
        v-show="entries.length"
        ref="list"
        :campaign-id="campaignId"
        :entries="entries"
        :writable="writable"
      />
      <template v-if="!entries.length">
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('chronicle.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="ui-hourglass"
          :text="full ? t('chronicle.empty') : t('chronicle.emptyPlayer')"
        >
          <template
            v-if="writable"
            #action
          >
            <BaseButton
              variant="primary"
              icon="aktion-hinzufuegen"
              @click="list?.openNew()"
            >
              {{ t("chronicle.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
      <div
        v-if="chronicle.hasNextPage.value"
        class="mt-4 flex justify-center"
      >
        <BaseButton
          :loading="chronicle.isFetchingNextPage.value"
          @click="chronicle.fetchNextPage()"
        >
          {{ t("chronicle.loadMore") }}
        </BaseButton>
      </div>
    </template>
  </SkeletonSwitch>
</template>

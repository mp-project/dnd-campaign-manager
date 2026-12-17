<script setup lang="ts">
/**
 * Tab „Inhalte“ (`/offiziell`): the official library, where every administrator keeps edition-free
 * official content (story content of every kind; rule content naming the rulesets it fits) and
 * publishes it as official packages, set up here on first use; below it each ruleset's workbench,
 * whose rule content and monsters form the base package of new campaigns, with its newest version.
 */
import { toRefSegment, toShortId } from "@dnd/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";

import { type OfficialRuleset, setUpOfficialLibrary, setUpWorkbench } from "../api";
import { useOfficialErrorText } from "../errors";
import { officialLibraryQuery, officialRulesetsQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = useOfficialErrorText();

const library = useQuery(officialLibraryQuery);
const libraryPath = computed(() => {
  const found = library.data.value?.library;
  return found ? `/k/${toRefSegment(found.id, found.slug)}` : null;
});
const setUpLibrary = useMutation({
  mutationFn: setUpOfficialLibrary,
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: globalKey("official") });
    toast.show(t("official.library.setUpToast"));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});

const rulesets = useQuery(officialRulesetsQuery);
const rows = computed(() => (rulesets.data.value?.data ?? []).filter((ruleset) => ruleset.status === "ACTIVE" || ruleset.workbench));

const setUp = useMutation({
  mutationFn: (ruleset: OfficialRuleset) => setUpWorkbench(ruleset.id),
  onSuccess: async (_answer, ruleset) => {
    await queryClient.invalidateQueries({ queryKey: globalKey("official") });
    toast.show(t("official.workbench.setUpToast", { name: ruleset.name }));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});

function workbenchPath(ruleset: OfficialRuleset): string | null {
  return ruleset.workbench ? `/k/${toRefSegment(ruleset.workbench.campaignId, ruleset.workbench.slug)}` : null;
}
</script>

<template>
  <section class="card mb-6 flex flex-col gap-3 p-4 md:flex-row md:items-center md:p-5">
    <div class="min-w-0 flex-1">
      <h2 class="font-semibold text-ink">
        {{ t("official.library.chip") }}
      </h2>
      <p class="text-[0.9375rem] text-ink-2">
        {{ t("official.library.subtitle") }}
      </p>
    </div>
    <SkeletonSwitch :loading="library.isPending.value">
      <template #skeleton>
        <Skeleton
          shape="chip"
          width="10rem"
        />
      </template>
      <BaseButton
        v-if="libraryPath"
        variant="primary"
        icon="nav-bibliothek"
        :to="libraryPath"
        data-track="official.library.open"
      >
        {{ t("official.library.open") }}
      </BaseButton>
      <BaseButton
        v-else
        variant="primary"
        icon="aktion-hinzufuegen"
        :loading="setUpLibrary.isPending.value"
        data-track="official.library.setUp"
        @click="setUpLibrary.mutate()"
      >
        {{ t("official.library.setUp") }}
      </BaseButton>
    </SkeletonSwitch>
  </section>

  <h2 class="mb-1 font-semibold text-ink">
    {{ t("official.workbench.sectionTitle") }}
  </h2>
  <p class="meta mb-4">
    {{ t("official.workbench.sectionHint") }}
  </p>
  <SkeletonSwitch :loading="rulesets.isPending.value">
    <template #skeleton>
      <div class="grid gap-4 md:grid-cols-2">
        <Skeleton
          v-for="index in 2"
          :key="index"
          shape="block"
          class="h-44"
        />
      </div>
    </template>
    <InfoNote
      v-if="rulesets.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(rulesets.error.value)) }}
    </InfoNote>
    <ul
      v-else-if="rows.length"
      class="grid gap-4 md:grid-cols-2"
    >
      <li
        v-for="ruleset in rows"
        :key="ruleset.id"
        class="card flex flex-col gap-3 p-4 md:p-5"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-semibold text-ink">
              {{ ruleset.name }}
            </h2>
            <p class="text-sm text-ink-2">
              {{ t("official.rulesets.codeEdition", { code: ruleset.code, year: ruleset.editionYear }) }}
            </p>
          </div>
        </div>
        <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt class="text-ink-2">
            {{ t("official.rulesets.workbench") }}
          </dt>
          <dd>{{ ruleset.workbench ? t("official.rulesets.workbenchReady") : t("official.rulesets.workbenchMissing") }}</dd>
          <dt class="text-ink-2">
            {{ t("official.rulesets.latest") }}
          </dt>
          <dd>
            {{
              ruleset.latestRelease
                ? t("official.rulesets.latestVersion", { label: ruleset.latestRelease.label, date: format.date(ruleset.latestRelease.readyAt ?? "", "date") })
                : t("official.rulesets.noVersion")
            }}
          </dd>
        </dl>
        <div class="mt-auto flex flex-wrap gap-2">
          <BaseButton
            v-if="workbenchPath(ruleset)"
            size="md"
            icon="nav-kompendium"
            :to="workbenchPath(ruleset) ?? undefined"
            data-track="official.workbench.open"
          >
            {{ t("official.workbench.open") }}
          </BaseButton>
          <BaseButton
            v-else
            size="md"
            icon="aktion-hinzufuegen"
            :loading="setUp.isPending.value && setUp.variables.value?.id === ruleset.id"
            :disabled="setUp.isPending.value"
            data-track="official.workbench.setUp"
            @click="setUp.mutate(ruleset)"
          >
            {{ t("official.workbench.setUp") }}
          </BaseButton>
          <BaseButton
            size="md"
            variant="ghost"
            icon="aktion-weiter"
            :to="{ name: 'official-ruleset', params: { ruleset: toShortId(ruleset.id) } }"
            data-track="official.ruleset.versions"
          >
            {{ t("official.workbench.toRuleset") }}
          </BaseButton>
        </div>
      </li>
    </ul>
    <EmptyState
      v-else
      icon="nav-inhalte"
      :text="t('official.rulesets.empty')"
    />
  </SkeletonSwitch>
</template>

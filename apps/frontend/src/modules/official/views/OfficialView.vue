<script setup lang="ts">
/**
 * „Offizielle Inhalte“ (`/offiziell`, administrators): every ruleset with its workbench, the
 * campaign its official content is kept in (rule content and monsters, edited with the app's
 * editors, shared by every administrator), and its newest official version. A ruleset without a
 * workbench sets one up here; „Verwalten“ opens the ruleset's page (changes, versions, texts).
 * „Regelwerk anlegen“ is the drawer `…/neu` over this page.
 */
import { toRefSegment, toShortId } from "@dnd/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";

import { type OfficialRuleset, setUpWorkbench } from "../api";
import { useOfficialErrorText } from "../errors";
import { officialRulesetsQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = useOfficialErrorText();
const { canGlobally } = useCan();

const rulesets = useQuery(officialRulesetsQuery);
const rows = computed(() => rulesets.data.value?.data ?? []);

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
  <PageHeader
    :title="t('official.title')"
    icon="nav-inhalte"
    :subtitle="t('official.subtitle')"
    :breadcrumb="[{ label: t('official.breadcrumb.account'), to: '/dashboard' }, { label: t('official.title') }]"
  >
    <template
      v-if="canGlobally('official.manage')"
      #actions
    >
      <BaseButton
        variant="primary"
        icon="aktion-hinzufuegen"
        :to="{ name: 'official-ruleset-new' }"
        data-track="official.ruleset.new"
      >
        {{ t("official.rulesets.create") }}
      </BaseButton>
    </template>
  </PageHeader>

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
          <StatusBadge :status="ruleset.status" />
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
          <dt class="text-ink-2">
            {{ t("official.rulesets.usage") }}
          </dt>
          <dd>{{ t("official.rulesets.campaigns", ruleset.usage.campaigns, { count: ruleset.usage.campaigns }) }}</dd>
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
            data-track="official.ruleset.open"
          >
            {{ t("official.rulesets.manage") }}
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
  <RouterView />
</template>

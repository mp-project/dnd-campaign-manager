<script setup lang="ts">
/**
 * „Meine Pakete“ (`/marktplatz/meine`): the account's public packages (the library has its own page) with every version and its review,
 * how many the plan allows, „Paket veröffentlichen“ (the drawer `…/veroeffentlichen` over this
 * page), a new version and withdrawing per package.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import UsageMeter from "@/components/data/UsageMeter.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey, meKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";

import { type OwnPackage, withdrawPackage } from "../api";
import MarketplaceTabs from "../components/MarketplaceTabs.vue";
import OwnPackageCard from "../components/OwnPackageCard.vue";
import { usePublishErrorText } from "../errors";
import { ownPackagesQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = usePublishErrorText();

const own = useQuery(ownPackagesQuery);
const packages = computed(() => (own.data.value?.data ?? []).filter((entry) => entry.visibility === "PUBLIC"));
const asking = ref<OwnPackage | null>(null);

const withdraw = useMutation({
  mutationFn: (entry: OwnPackage) => withdrawPackage(entry.id),
  onSuccess: (_answer, entry) => {
    asking.value = null;
    void queryClient.invalidateQueries({ queryKey: meKey("marketplace") });
    void queryClient.invalidateQueries({ queryKey: globalKey("marketplace") });
    toast.show(t("marketplace.own.withdrawnToast", { name: entry.title }));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});
</script>

<template>
  <PageHeader
    :title="t('marketplace.title')"
    icon="nav-marketplace"
    :subtitle="t('marketplace.own.subtitle')"
    :breadcrumb="[{ label: t('marketplace.breadcrumb.account'), to: '/dashboard' }, { label: t('marketplace.title'), to: { name: 'marketplace' } }, { label: t('marketplace.tabs.own') }]"
  >
    <template #actions>
      <BaseButton
        variant="primary"
        icon="nav-marketplace"
        :to="{ name: 'marketplace-publish' }"
        data-track="marketplace.publish.open"
      >
        {{ t("marketplace.publish.open") }}
      </BaseButton>
    </template>
  </PageHeader>
  <MarketplaceTabs />

  <SkeletonSwitch :loading="own.isPending.value">
    <template #skeleton>
      <div class="mt-4 grid gap-4">
        <Skeleton
          v-for="index in 3"
          :key="index"
          shape="block"
          class="h-40"
        />
      </div>
    </template>
    <InfoNote
      v-if="own.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(own.error.value)) }}
    </InfoNote>
    <div
      v-else-if="own.data.value"
      class="mt-4 grid gap-4"
    >
      <div class="card p-4">
        <UsageMeter
          :label="t('marketplace.own.usage')"
          :used="own.data.value.usage.used"
          :limit="own.data.value.usage.limit"
          :used-text="format.number(own.data.value.usage.used)"
          :limit-text="format.number(own.data.value.usage.limit)"
        />
      </div>
      <ul
        v-if="packages.length"
        class="grid gap-4"
      >
        <li
          v-for="entry in packages"
          :key="entry.id"
        >
          <OwnPackageCard
            :entry="entry"
            @withdraw="asking = $event"
          />
        </li>
      </ul>
      <EmptyState
        v-else
        icon="nav-marketplace"
        :text="t('marketplace.own.empty')"
      >
        <template #action>
          <BaseButton
            variant="primary"
            icon="nav-marketplace"
            :to="{ name: 'marketplace-publish' }"
          >
            {{ t("marketplace.publish.open") }}
          </BaseButton>
        </template>
      </EmptyState>
    </div>
  </SkeletonSwitch>

  <ModalDialog
    :model-value="asking !== null"
    :title="t('marketplace.own.withdrawTitle')"
    :busy="withdraw.isPending.value"
    @update:model-value="(open: boolean) => !open && (asking = null)"
  >
    <p>{{ t("marketplace.own.withdrawText", { name: asking?.title ?? "" }) }}</p>
    <template #footer>
      <BaseButton
        :disabled="withdraw.isPending.value"
        @click="asking = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="aktion-loeschen"
        :loading="withdraw.isPending.value"
        @click="asking && withdraw.mutate(asking)"
      >
        {{ t("marketplace.own.withdraw") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>

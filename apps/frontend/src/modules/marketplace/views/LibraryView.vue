<script setup lang="ts">
/**
 * „Meine Bibliothek“ (`/bibliothek`): the account's library, private packages saved from a
 * campaign that only their author sees and takes into other campaigns. Each entry with its
 * versions; saving content (the drawer `…/speichern` over this page), a new version, opening an
 * entry to take it over (`…/:package`), publishing it in the marketplace and removing it. Entries
 * share the plan's limit with the marketplace packages. Opened from a campaign's „Übernehmen“ menu
 * (`?ziel=<campaign>`), it says where entries go and their dialog preselects that campaign.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import UsageMeter from "@/components/data/UsageMeter.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey } from "@/core/api/errors";
import { myCampaignsQuery } from "@/core/campaign/campaign";
import { meKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";

import { type OwnPackage, withdrawPackage } from "../api";
import OwnPackageCard from "../components/OwnPackageCard.vue";
import { usePublishErrorText } from "../errors";
import { ownPackagesQuery } from "../queries";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = usePublishErrorText();

const route = useRoute();
const target = computed(() => (typeof route.query.ziel === "string" ? route.query.ziel : undefined));
const campaigns = useQuery(myCampaignsQuery);
const targetName = computed(() => campaigns.data.value?.data.find((campaign) => campaign.id === target.value)?.name);

const own = useQuery(ownPackagesQuery);
const entries = computed(() => (own.data.value?.data ?? []).filter((entry) => entry.visibility === "PRIVATE" && !entry.withdrawnAt));
const asking = ref<OwnPackage | null>(null);

const remove = useMutation({
  mutationFn: (entry: OwnPackage) => withdrawPackage(entry.id),
  onSuccess: (_answer, entry) => {
    asking.value = null;
    void queryClient.invalidateQueries({ queryKey: meKey("marketplace") });
    toast.show(t("marketplace.library.removedToast", { name: entry.title }));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});
</script>

<template>
  <PageHeader
    :title="t('marketplace.library.title')"
    icon="nav-bibliothek"
    :subtitle="t('marketplace.library.subtitle')"
    :breadcrumb="[{ label: t('marketplace.breadcrumb.account'), to: '/dashboard' }, { label: t('marketplace.library.title') }]"
  >
    <template #actions>
      <BaseButton
        variant="primary"
        icon="nav-bibliothek"
        :to="{ name: 'library-save' }"
        data-track="marketplace.library.open"
      >
        {{ t("marketplace.library.open") }}
      </BaseButton>
    </template>
  </PageHeader>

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
      <InfoNote
        v-if="targetName"
        icon="nav-bibliothek"
      >
        {{ t("marketplace.library.forCampaign", { name: targetName }) }}
      </InfoNote>
      <div class="card p-4">
        <UsageMeter
          :label="t('marketplace.library.usage')"
          :used="own.data.value.usage.used"
          :limit="own.data.value.usage.limit"
          :used-text="format.number(own.data.value.usage.used)"
          :limit-text="format.number(own.data.value.usage.limit)"
        />
      </div>
      <ul
        v-if="entries.length"
        class="grid gap-4"
      >
        <li
          v-for="entry in entries"
          :key="entry.id"
        >
          <OwnPackageCard
            :entry="entry"
            library
            :target="target"
            @withdraw="asking = $event"
          />
        </li>
      </ul>
      <EmptyState
        v-else
        icon="nav-bibliothek"
        :text="t('marketplace.library.empty')"
      >
        <template #action>
          <BaseButton
            variant="primary"
            icon="nav-bibliothek"
            :to="{ name: 'library-save' }"
          >
            {{ t("marketplace.library.open") }}
          </BaseButton>
        </template>
      </EmptyState>
    </div>
  </SkeletonSwitch>

  <ModalDialog
    :model-value="asking !== null"
    :title="t('marketplace.library.removeTitle')"
    :busy="remove.isPending.value"
    @update:model-value="(open: boolean) => !open && (asking = null)"
  >
    <p>{{ t("marketplace.library.removeText", { name: asking?.title ?? "" }) }}</p>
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
        {{ t("marketplace.library.remove") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>

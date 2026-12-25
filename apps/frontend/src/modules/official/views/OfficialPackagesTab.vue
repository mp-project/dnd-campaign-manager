<script setup lang="ts">
/**
 * Tab „Pakete“ (`/offiziell/pakete`): every official marketplace package (submitted from a
 * workbench or an official campaign; every administrator keeps them) with its versions, a new
 * version and „Entfernen“ (for good, after asking). A content package can be offered to new
 * campaigns of its edition („Beim Anlegen anbieten“, saved at once), which then take it along.
 * „Pakete erzeugen“ opens the drawer making packages from official content.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey, meKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { deletePackage, type OwnPackage } from "@/modules/marketplace/api";
import OwnPackageCard from "@/modules/marketplace/components/OwnPackageCard.vue";
import { ownPackagesQuery } from "@/modules/marketplace/queries";

import { setPackageOffered } from "../api";
import { useOfficialErrorText } from "../errors";

const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = useOfficialErrorText();

const own = useQuery(ownPackagesQuery);
const rows = computed(() => (own.data.value?.data ?? []).filter((entry) => entry.fromWorkbench));
const asking = ref<OwnPackage | null>(null);

const refresh = () =>
  Promise.all([queryClient.invalidateQueries({ queryKey: meKey("marketplace") }), queryClient.invalidateQueries({ queryKey: globalKey("marketplace") })]);

const offer = useMutation({
  mutationFn: ({ entry, offered }: { entry: OwnPackage; offered: boolean }) => setPackageOffered(entry.id, offered),
  onSuccess: (_answer, { entry, offered }) => {
    void refresh();
    toast.show(t(offered ? "official.packages.offeredToast" : "official.packages.notOfferedToast", { name: entry.title }));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});

const remove = useMutation({
  mutationFn: (entry: OwnPackage) => deletePackage(entry.id),
  onSuccess: (_answer, entry) => {
    asking.value = null;
    void refresh();
    toast.show(t("marketplace.own.removedToast", { name: entry.title }));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});

/** Offered only while it is a listed public content package. */
const offerable = (entry: OwnPackage) => entry.kind === "CONTENT" && entry.visibility === "PUBLIC" && entry.listed;
</script>

<template>
  <div class="mb-4 flex justify-end">
    <BaseButton
      icon="nav-marketplace"
      :to="{ name: 'official-packages-generate' }"
      data-track="official.package.generate"
    >
      {{ t("official.packages.generate.open") }}
    </BaseButton>
  </div>
  <SkeletonSwitch :loading="own.isPending.value">
    <template #skeleton>
      <div class="grid gap-4">
        <Skeleton
          v-for="index in 2"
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
    <ul
      v-else-if="rows.length"
      class="grid gap-4"
    >
      <li
        v-for="entry in rows"
        :key="entry.id"
      >
        <OwnPackageCard
          :entry="entry"
          @remove="asking = $event"
        >
          <ToggleSwitch
            v-if="offerable(entry)"
            :model-value="entry.offeredOnCreate"
            :label="t('official.packages.offered')"
            :description="t('official.packages.offeredHint')"
            :disabled="offer.isPending.value"
            data-track="official.package.offered"
            @update:model-value="(offered: boolean) => offer.mutate({ entry, offered })"
          />
        </OwnPackageCard>
      </li>
    </ul>
    <EmptyState
      v-else
      icon="nav-marketplace"
      :text="t('official.packages.empty')"
    />
  </SkeletonSwitch>

  <ModalDialog
    :model-value="asking !== null"
    :title="t('marketplace.own.removeTitle')"
    :busy="remove.isPending.value"
    @update:model-value="(open: boolean) => !open && (asking = null)"
  >
    <p>{{ t("marketplace.own.removeText", { name: asking?.title ?? "" }) }}</p>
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
        {{ t("marketplace.own.remove") }}
      </BaseButton>
    </template>
  </ModalDialog>
  <RouterView />
</template>

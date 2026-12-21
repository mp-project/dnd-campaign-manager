<script setup lang="ts">
/**
 * „Meine Bibliothek“ (`/bibliothek`, set up on the first visit): what the account keeps of its own.
 * Eigene Inhalte: the kinds of content written in the library (`LibraryContents`). Bündel: private
 * packages of library content or whole campaigns that only their author sees and takes into
 * campaigns, counting towards the account's storage (meter with the library's share); saving one
 * (the drawer `…/speichern`, from the library), a new version, opening an entry to take it over
 * (`…/:package`), publishing it in the marketplace. Im Marktplatz veröffentlicht (only while the
 * account has published packages, pending ones included): each with its versions and their review,
 * the plan's package limit, a new version and „Paket veröffentlichen“ (the drawer
 * `…/veroeffentlichen`). „Entfernen“ deletes either kind for good after asking. Opened from a
 * campaign's „Übernehmen“ menu (`?ziel=<campaign>`), it says where entries go and their dialog
 * preselects that campaign.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import UsageMeter from "@/components/data/UsageMeter.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey, meKey } from "@/core/api/queryClient";
import { myCampaignsQuery } from "@/core/campaign/campaign";
import { libraryQuery } from "@/core/campaign/library";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";

import { deletePackage, type OwnPackage } from "../api";
import LibraryContents from "../components/LibraryContents.vue";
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

const library = useQuery(libraryQuery);
const own = useQuery(ownPackagesQuery);
const entries = computed(() => (own.data.value?.data ?? []).filter((entry) => entry.visibility === "PRIVATE" && !entry.withdrawnAt));
// Packages withdrawn before packages were deleted instead are neither published nor pending.
const published = computed(() => (own.data.value?.data ?? []).filter((entry) => entry.visibility === "PUBLIC" && !entry.withdrawnAt));
const asking = ref<OwnPackage | null>(null);
const askingLibrary = computed(() => asking.value?.visibility === "PRIVATE");

const remove = useMutation({
  mutationFn: (entry: OwnPackage) => deletePackage(entry.id),
  onSuccess: (_answer, entry) => {
    asking.value = null;
    void queryClient.invalidateQueries({ queryKey: meKey("marketplace") });
    void queryClient.invalidateQueries({ queryKey: globalKey("marketplace") });
    toast.show(
      entry.visibility === "PRIVATE"
        ? t("marketplace.library.removedToast", { name: entry.title })
        : t("marketplace.own.removedToast", { name: entry.title }),
    );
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
        :to="{ name: 'library-save', query: library.data.value ? { kampagne: library.data.value.id } : {} }"
        data-track="marketplace.library.createBundle"
      >
        {{ t("marketplace.library.createBundle") }}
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
      class="mt-4 grid gap-9"
    >
      <LibraryContents />
      <section
        class="grid gap-4"
        aria-labelledby="library-entries"
      >
        <div>
          <h2
            id="library-entries"
            class="section-title flex items-center gap-3"
          >
            <Icon
              name="nav-bibliothek"
              :size="24"
              class="text-gold"
            /><span>{{ t("marketplace.library.sectionLibrary") }} <span class="num font-normal text-ink-2">({{ entries.length }})</span></span>
          </h2>
          <p class="meta mt-1">
            {{ t("marketplace.library.sectionLibraryHint") }}
          </p>
        </div>
        <InfoNote
          v-if="targetName"
          icon="nav-bibliothek"
        >
          {{ t("marketplace.library.forCampaign", { name: targetName }) }}
        </InfoNote>
        <div class="card grid gap-1 p-4">
          <UsageMeter
            :label="t('marketplace.library.usage')"
            :used="own.data.value.storage.usedBytes"
            :limit="own.data.value.storage.limitBytes"
            :used-text="format.bytes(own.data.value.storage.usedBytes)"
            :limit-text="format.bytes(own.data.value.storage.limitBytes)"
          />
          <p class="meta">
            {{ t("marketplace.library.usageLibrary", { size: format.bytes(own.data.value.storage.libraryBytes) }) }}
          </p>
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
              @remove="asking = $event"
            />
          </li>
        </ul>
        <EmptyState
          v-else
          compact
          icon="nav-bibliothek"
          :text="t('marketplace.library.empty')"
        />
      </section>

      <section
        v-if="published.length"
        class="grid gap-4"
        aria-labelledby="library-published"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="library-published"
              class="section-title flex items-center gap-3"
            >
              <Icon
                name="nav-marketplace"
                :size="24"
                class="text-gold"
              /><span>{{ t("marketplace.own.section") }} <span class="num font-normal text-ink-2">({{ published.length }})</span></span>
            </h2>
            <p class="meta mt-1">
              {{ t("marketplace.own.sectionHint") }}
            </p>
          </div>
          <BaseButton
            icon="nav-marketplace"
            :to="{ name: 'marketplace-publish' }"
            data-track="marketplace.publish.open"
          >
            {{ t("marketplace.own.publish") }}
          </BaseButton>
        </div>
        <div class="card p-4">
          <UsageMeter
            :label="t('marketplace.own.usage')"
            :used="own.data.value.usage.used"
            :limit="own.data.value.usage.limit"
            :used-text="format.number(own.data.value.usage.used)"
            :limit-text="format.number(own.data.value.usage.limit)"
          />
        </div>
        <ul class="grid gap-4">
          <li
            v-for="entry in published"
            :key="entry.id"
          >
            <OwnPackageCard
              :entry="entry"
              @remove="asking = $event"
            />
          </li>
        </ul>
      </section>
    </div>
  </SkeletonSwitch>

  <ModalDialog
    :model-value="asking !== null"
    :title="askingLibrary ? t('marketplace.library.removeTitle') : t('marketplace.own.removeTitle')"
    :busy="remove.isPending.value"
    @update:model-value="(open: boolean) => !open && (asking = null)"
  >
    <p>
      {{
        askingLibrary
          ? t("marketplace.library.removeText", { name: asking?.title ?? "" })
          : t("marketplace.own.removeText", { name: asking?.title ?? "" })
      }}
    </p>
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

  <RouterView :key="$route.fullPath" />
</template>

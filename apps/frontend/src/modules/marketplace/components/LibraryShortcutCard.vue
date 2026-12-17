<script setup lang="ts">
/**
 * The dashboard's way to the library and the marketplace: the account's storage (the library's share
 * below), then the three packages updated last in the marketplace, each opening its page, and links
 * to both pages.
 */
import { toRefSegment } from "@dnd/contracts";
import { useInfiniteQuery, useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Badge from "@/components/base/Badge.vue";
import UsageMeter from "@/components/data/UsageMeter.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { marketplacePackagesQuery, ownPackagesQuery } from "../queries";
import PackageCover from "./PackageCover.vue";

const SHOWN = 3;

// i18n-dynamic: marketplace.kinds.*
const { t } = useAppI18n();
const format = useFormat();
const own = useQuery(ownPackagesQuery);
const latest = useInfiniteQuery(marketplacePackagesQuery({ sort: "updated" }));
const packages = computed(() => (latest.data.value?.pages[0]?.data ?? []).slice(0, SHOWN));
const storage = computed(() => own.data.value?.storage);
</script>

<template>
  <SectionCard
    :title="t('marketplace.dashboard.title')"
    icon="nav-bibliothek"
  >
    <div
      v-if="storage"
      class="mb-4 grid gap-1"
    >
      <UsageMeter
        :label="t('marketplace.library.usage')"
        :used="storage.usedBytes"
        :limit="storage.limitBytes"
        :used-text="format.bytes(storage.usedBytes)"
        :limit-text="format.bytes(storage.limitBytes)"
      />
      <p class="meta">
        {{ t("marketplace.library.usageLibrary", { size: format.bytes(storage.libraryBytes) }) }}
      </p>
    </div>
    <template v-if="packages.length">
      <h3 class="eyebrow mb-2">
        {{ t("marketplace.dashboard.latest") }}
      </h3>
      <ul class="mb-4 flex flex-col gap-2.5">
        <li
          v-for="entry in packages"
          :key="entry.id"
          class="flex items-center gap-3"
        >
          <PackageCover
            class="h-11 w-14 shrink-0 overflow-hidden rounded-[6px]"
            :cover="entry.cover"
            :kind="entry.kind"
            alt=""
            :icon-size="20"
          />
          <div class="min-w-0 flex-1">
            <RouterLink
              :to="{ name: 'marketplace-package', params: { package: toRefSegment(entry.id) } }"
              class="name-link block truncate hover:underline"
            >
              {{ entry.title }}
            </RouterLink>
            <p class="meta flex items-center gap-1.5">
              <Badge
                v-if="entry.official"
                tone="gold"
                icon="ui-shield"
              >
                {{ t("marketplace.official") }}
              </Badge>
              <span class="truncate">{{ t(`marketplace.kinds.${entry.kind}`) }}</span>
            </p>
          </div>
        </li>
      </ul>
    </template>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        size="sm"
        icon="nav-bibliothek"
        :to="{ name: 'library' }"
      >
        {{ t("marketplace.dashboard.library") }}
      </BaseButton>
      <BaseButton
        size="sm"
        icon="nav-marketplace"
        :to="{ name: 'marketplace' }"
      >
        {{ t("marketplace.dashboard.marketplace") }}
      </BaseButton>
    </div>
  </SectionCard>
</template>

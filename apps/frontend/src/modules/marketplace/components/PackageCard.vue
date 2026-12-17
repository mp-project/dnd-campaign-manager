<script setup lang="ts">
/**
 * A package in the marketplace's grid: its sign by kind, title, summary, kind, language, edition
 * and tags, who made it, the version others see and how often it was adopted. The title opens the
 * package's page (`marketplace-package`).
 */
import { toRefSegment } from "@dnd/contracts";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { MarketplacePackage } from "../api";
import { packageKindIcon } from "../model";
import PackageCover from "./PackageCover.vue";

defineProps<{ entry: MarketplacePackage }>();

// i18n-dynamic: marketplace.kinds.*, marketplace.languages.*
const { t } = useAppI18n();
const { number } = useFormat();
</script>

<template>
  <article class="card flex h-full flex-col p-1.5">
    <PackageCover
      class="h-[140px]"
      :cover="entry.cover"
      :kind="entry.kind"
      alt=""
    />
    <div class="flex min-w-0 flex-1 flex-col px-3 pt-2.5 pb-2">
      <h3 class="text-[1.125rem] leading-tight break-words">
        <RouterLink
          class="name-link"
          :to="{ name: 'marketplace-package', params: { package: toRefSegment(entry.id) }, query: $route.query }"
          data-track="marketplace.open"
        >
          {{ entry.title }}
        </RouterLink>
      </h3>
      <p class="mt-1 text-[0.9375rem] text-ink-2">
        {{ entry.summary }}
      </p>
      <div class="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge
          v-if="entry.official"
          tone="gold"
          icon="nav-regelwerk"
        >
          {{ t("marketplace.official") }}
        </Badge>
        <Badge
          tone="outline"
          :icon="packageKindIcon(entry.kind)"
        >
          {{ t(`marketplace.kinds.${entry.kind}`) }}
        </Badge>
        <Badge tone="neutral">
          {{ t(`marketplace.languages.${entry.language}`) }}
        </Badge>
        <Badge
          v-if="entry.editionYear"
          tone="sand"
          icon="nav-regelwerk"
        >
          {{ t("marketplace.edition", { year: entry.editionYear }) }}
        </Badge>
        <Badge
          v-for="tag in entry.tags.slice(0, 3)"
          :key="tag"
          tone="blue"
        >
          {{ tag }}
        </Badge>
      </div>
      <p class="meta mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3">
        <span>{{ t("marketplace.card.by", { name: entry.author.displayName }) }}</span>
        <span>{{ t("marketplace.card.version", { label: entry.versionLabel }) }}</span>
        <span class="num inline-flex items-center gap-1"><Icon
          name="aktion-import"
          :size="16"
        />{{ t("marketplace.card.adoptions", entry.adoptionCount, { count: number(entry.adoptionCount) }) }}</span>
      </p>
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * The shelf of official packages above the marketplace (shown while nothing is searched or
 * filtered): the most adopted one large with a tile per kind of content it holds (each opening
 * its page at that kind), the others as cards below, both as sliders: the shelf stays about as
 * high however much the packages hold.
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import PagedSlider from "@/components/page/PagedSlider.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { MarketplacePackage } from "../api";
import { packageIn, usePackageLanguage } from "../language";
import { contentFileIcon, packageKindIcon } from "../model";
import { usePartLabel } from "../parts";
import { marketplacePackageQuery } from "../queries";
import PackageCard from "./PackageCard.vue";
import PackageCover from "./PackageCover.vue";

const props = defineProps<{ packages: readonly MarketplacePackage[] }>();

// i18n-dynamic: marketplace.kinds.*
const { t } = useAppI18n();
const format = useFormat();
const partLabel = usePartLabel();

const language = usePackageLanguage();
const featured = computed(() => (props.packages[0] ? packageIn(props.packages[0], language.value) : undefined));
const others = computed(() => props.packages.slice(1));
const detail = useQuery(computed(() => ({ ...marketplacePackageQuery(featured.value?.id ?? ""), enabled: !!featured.value })));
const parts = computed(() => detail.data.value?.version.contents ?? []);

const pageOf = (entry: MarketplacePackage, part?: string) => ({
  name: "marketplace-package",
  params: { package: toRefSegment(entry.id) },
  query: part ? { bereich: part } : {},
});
</script>

<template>
  <section
    v-if="featured"
    class="shelf"
    aria-labelledby="marketplace-shelf-title"
  >
    <header class="mb-4 flex items-center gap-3">
      <span
        class="shelf-seal"
        aria-hidden="true"
      ><Icon
        name="ui-shield"
        :size="24"
      /></span>
      <div class="min-w-0">
        <h2
          id="marketplace-shelf-title"
          class="font-display text-[1.375rem] text-gold-light"
        >
          {{ t("marketplace.shelf.title") }}
        </h2>
        <p class="text-[0.9375rem] text-parchment/80">
          {{ t("marketplace.shelf.subtitle") }}
        </p>
      </div>
    </header>

    <div class="grid gap-4 lg:grid-cols-[5fr_7fr]">
      <article class="card flex flex-col p-1.5">
        <PackageCover
          class="h-32 md:h-36"
          :cover="featured.cover"
          :kind="featured.kind"
          alt=""
        />
        <div class="flex flex-1 flex-col gap-2 px-2.5 pt-2.5 pb-1.5">
          <div class="flex flex-wrap gap-1.5">
            <Badge
              tone="gold"
              icon="ui-shield"
            >
              {{ t("marketplace.official") }}
            </Badge>
            <Badge
              tone="outline"
              :icon="packageKindIcon(featured.kind)"
            >
              {{ t(`marketplace.kinds.${featured.kind}`) }}
            </Badge>
          </div>
          <h3 class="text-[1.25rem] leading-tight">
            <RouterLink
              class="name-link"
              :to="pageOf(featured)"
              data-track="marketplace.shelf.open"
            >
              {{ featured.title }}
            </RouterLink>
          </h3>
          <p class="meta num">
            <template v-if="featured.contentCount">
              {{ t("marketplace.card.contents", featured.contentCount, { count: format.number(featured.contentCount) }) }} ·
            </template>{{ t("marketplace.card.version", { label: featured.versionLabel }) }}<template v-if="featured.editionYear">
              · {{ t("marketplace.edition", { year: featured.editionYear }) }}
            </template>
          </p>
          <p class="line-clamp-3 text-[0.9375rem] text-ink-2">
            {{ featured.summary }}
          </p>
          <p
            v-if="featured.usedIn.length"
            class="flex items-start gap-1.5 text-[0.9375rem] text-ok"
          >
            <Icon
              name="ui-check-circle"
              :size="16"
              class="mt-0.5 shrink-0"
            />
            <span>{{ t("marketplace.card.usedIn", { names: format.list(featured.usedIn.map((campaign) => campaign.name)) }) }}</span>
          </p>
          <BaseButton
            class="mt-auto w-full"
            variant="primary"
            icon="aktion-ansehen"
            :to="pageOf(featured)"
            data-track="marketplace.shelf.view"
          >
            {{ t("marketplace.shelf.view") }}
          </BaseButton>
        </div>
      </article>

      <div v-if="parts.length">
        <p class="shelf-eyebrow">
          {{ t("marketplace.shelf.areas") }}
        </p>
        <PagedSlider
          v-slot="{ item: part }"
          :items="parts"
          :item-key="(part) => part.file"
          :label="t('marketplace.shelf.areas')"
          :rows="5"
          :columns="2"
          :min-width="230"
          dark
        >
          <RouterLink
            class="shelf-tile"
            :to="pageOf(featured, part.file)"
            data-track="marketplace.shelf.area"
            :data-track-detail="part.file"
          >
            <span
              class="shelf-tile-icon"
              aria-hidden="true"
            ><Icon
              :name="contentFileIcon(part.file)"
              :size="20"
            /></span>
            <span class="min-w-0 flex-1 truncate font-heading font-bold text-heading">{{ partLabel(part.file, part.count) }}</span>
            <Icon
              name="ui-chevron-right"
              :size="16"
              class="text-ink-2"
            />
          </RouterLink>
        </PagedSlider>
      </div>
    </div>

    <template v-if="others.length">
      <p class="shelf-eyebrow mt-5">
        {{ t("marketplace.shelf.more") }}
      </p>
      <PagedSlider
        v-slot="{ item }"
        :items="others"
        :item-key="(item) => item.id"
        :label="t('marketplace.shelf.more')"
        :rows="1"
        :columns="4"
        :min-width="240"
        dark
      >
        <PackageCard :entry="item" />
      </PagedSlider>
    </template>
  </section>
</template>

<style scoped>
.shelf {
  margin-bottom: 1.75rem;
  padding: 1.125rem 1.5rem 1.5rem;
  border: 1px solid var(--color-gold);
  border-radius: var(--radius-card);
  background: radial-gradient(circle at 20% 0%, var(--color-navy-800), var(--color-navy-950) 70%);
  box-shadow: inset 0 0 0 3px var(--color-navy-950), inset 0 0 0 4px var(--color-gold-soft);
  color: var(--color-parchment);
}

.shelf-seal {
  display: flex;
  height: 3rem;
  width: 3rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--color-gold);
  border-radius: 999px;
  color: var(--color-gold-light);
}

.shelf-eyebrow {
  margin-bottom: 0.5rem;
  color: var(--color-gold-light);
  font-size: 0.8125rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.shelf-tile {
  display: flex;
  min-height: 4rem;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-card);
  background: var(--color-parchment-card);
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.shelf-tile:hover,
.shelf-tile:focus-visible { border-color: var(--color-gold); transform: translateY(-1px); }

.shelf-tile-icon {
  display: flex;
  height: 2.625rem;
  width: 2.625rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1.5px solid var(--color-gold);
  border-radius: 999px;
  background: var(--color-navy-900);
  color: var(--color-gold-light);
}

:root[data-reduced-motion] .shelf-tile { transition: none; }
</style>

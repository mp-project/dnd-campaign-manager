<script setup lang="ts">
/**
 * A package in the marketplace: its cover (else the crest of its kind), title, kind with the
 * number of contents, where it comes from (official, its author or the viewer), version and
 * edition, the viewer's campaigns already using it, and „Ansehen“ opening its page
 * (`marketplace-package`).
 */
import { toRefSegment } from "@dnd/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { meQuery } from "@/core/auth/session";

import type { MarketplacePackage } from "../api";
import { packageIn, usePackageLanguage } from "../language";
import { packageKindIcon } from "../model";
import PackageCover from "./PackageCover.vue";

const props = defineProps<{ entry: MarketplacePackage }>();

// i18n-dynamic: marketplace.kinds.*
const { t } = useAppI18n();
const format = useFormat();
const route = useRoute();
const me = useQuery(meQuery);
const language = usePackageLanguage();
const shown = computed(() => packageIn(props.entry, language.value));

const to = computed(() => ({ name: "marketplace-package", params: { package: toRefSegment(props.entry.id) }, query: route.query }));
const own = computed(() => me.data.value?.id === props.entry.author.id);
</script>

<template>
  <article class="card flex h-full flex-col p-1.5">
    <PackageCover
      class="h-28 md:h-[7.5rem]"
      :cover="entry.cover"
      :kind="entry.kind"
      :icon-size="40"
      alt=""
    />
    <div class="flex min-w-0 flex-1 flex-col gap-2 px-2.5 pt-2.5 pb-1.5">
      <h3 class="text-[1.125rem] leading-tight break-words">
        <RouterLink
          class="name-link"
          :to="to"
          data-track="marketplace.open"
        >
          {{ shown.title }}
        </RouterLink>
      </h3>
      <p class="meta flex items-center gap-1.5">
        <Icon
          :name="packageKindIcon(entry.kind)"
          :size="16"
          class="text-brand"
        />
        <span>{{ t(`marketplace.kinds.${entry.kind}`) }}<template v-if="entry.contentCount"> · {{ t("marketplace.card.contents", entry.contentCount, { count: format.number(entry.contentCount) }) }}</template></span>
      </p>
      <p class="line-clamp-2 text-[0.9375rem] text-ink-2">
        {{ shown.summary }}
      </p>
      <div class="flex flex-wrap items-center gap-1.5">
        <Badge
          v-if="entry.official"
          tone="gold"
          icon="ui-shield"
        >
          {{ t("marketplace.official") }}
        </Badge>
        <Badge
          v-else-if="own"
          tone="gold"
        >
          {{ t("marketplace.card.fromYou") }}
        </Badge>
        <Badge
          v-else
          tone="blue"
          icon="ui-user"
        >
          {{ entry.author.displayName }}
        </Badge>
        <span class="meta num">{{ t("marketplace.card.version", { label: entry.versionLabel }) }}</span>
        <span
          v-if="entry.editionYear"
          class="meta inline-flex items-center gap-1"
        ><Icon
          name="nav-regelwerk"
          :size="16"
        />{{ t("marketplace.edition", { year: entry.editionYear }) }}</span>
      </div>
      <p
        v-if="entry.usedIn.length"
        class="flex items-start gap-1.5 text-[0.9375rem] text-ok"
      >
        <Icon
          name="ui-check-circle"
          :size="16"
          class="mt-0.5 shrink-0"
        />
        <span>{{ t("marketplace.card.usedIn", { names: format.list(entry.usedIn.map((campaign) => campaign.name)) }) }}</span>
      </p>
      <p
        v-else-if="entry.adoptionCount"
        class="meta num inline-flex items-center gap-1"
      >
        <Icon
          name="aktion-import"
          :size="16"
        />{{ t("marketplace.card.adoptions", entry.adoptionCount, { count: format.number(entry.adoptionCount) }) }}
      </p>
      <BaseButton
        class="mt-auto w-full"
        variant="primary"
        icon="aktion-ansehen"
        :to="to"
        data-track="marketplace.view"
      >
        {{ t("marketplace.card.view") }}
      </BaseButton>
    </div>
  </article>
</template>

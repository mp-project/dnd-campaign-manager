<script setup lang="ts">
/**
 * An own package with how it stands (in the marketplace, withdrawn, locked by the reviewers with
 * their reason) and every version with its review: being built, in review, approved, rejected with
 * the reviewers' reason, or failed. The menu views it in the marketplace, submits a new version
 * (not while one is built or reviewed) or withdraws it (`withdraw`, the page asks first).
 */
import { toRefSegment } from "@dnd/contracts";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { OwnPackage } from "../api";
import { packageKindIcon } from "../model";
import PackageCover from "./PackageCover.vue";

const props = defineProps<{ entry: OwnPackage }>();
const emit = defineEmits<{ withdraw: [entry: OwnPackage] }>();

// i18n-dynamic: marketplace.kinds.*, marketplace.own.failures.*
const { t } = useAppI18n();
const format = useFormat();

const cover = computed(() => props.entry.versions.find((version) => version.id === props.entry.listedVersionId)?.cover ?? props.entry.versions[0]?.cover ?? null);
const pending = computed(() => props.entry.versions.some((version) => version.status === "BUILDING" || version.status === "IN_REVIEW"));
const menu = computed<DropdownItem[]>(() => [
  ...(props.entry.listed
    ? [{ label: t("marketplace.own.view"), icon: "aktion-ansehen" as const, to: { name: "marketplace-package", params: { package: toRefSegment(props.entry.id) } } }]
    : []),
  ...(pending.value
    ? []
    : [{ label: t("marketplace.own.newVersion"), icon: "aktion-bearbeiten" as const, to: { name: "marketplace-publish", query: { paket: props.entry.id } }, track: "marketplace.own.newVersion" }]),
  ...(props.entry.withdrawnAt
    ? []
    : [{ label: t("marketplace.own.withdraw"), icon: "aktion-loeschen" as const, danger: true, action: () => emit("withdraw", props.entry), track: "marketplace.own.withdraw" }]),
]);

const FAILURES = new Set(["campaignGone", "storage", "unexpected"]);
function failureText(failure: string | null): string {
  return t(`marketplace.own.failures.${failure && FAILURES.has(failure) ? failure : "unexpected"}` as never);
}
</script>

<template>
  <article class="card flex flex-col gap-4 p-3 md:flex-row">
    <PackageCover
      class="h-[120px] shrink-0 md:w-[180px]"
      :cover="cover"
      :kind="entry.kind"
      alt=""
      :icon-size="40"
    />
    <div class="grid min-w-0 flex-1 gap-3">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <h3 class="text-[1.125rem] leading-tight break-words">
            {{ entry.title }}
          </h3>
          <p class="mt-1 text-[0.9375rem] text-ink-2">
            {{ entry.summary }}
          </p>
        </div>
        <DropdownMenu
          v-if="menu.length"
          :label="t('marketplace.own.actions', { name: entry.title })"
          :items="menu"
        />
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <Badge
          tone="outline"
          :icon="packageKindIcon(entry.kind)"
        >
          {{ t(`marketplace.kinds.${entry.kind}`) }}
        </Badge>
        <Badge
          v-if="entry.lockedAt"
          tone="danger"
          icon="ui-lock"
        >
          {{ t("marketplace.own.locked") }}
        </Badge>
        <Badge
          v-else-if="entry.withdrawnAt"
          tone="neutral"
        >
          {{ t("marketplace.own.withdrawn") }}
        </Badge>
        <Badge
          v-else-if="entry.listed"
          tone="ok"
          icon="nav-marketplace"
        >
          {{ t("marketplace.own.listed") }}
        </Badge>
        <Badge
          v-else
          tone="warn"
        >
          {{ t("marketplace.own.notListed") }}
        </Badge>
        <span class="meta num">{{ t("marketplace.card.adoptions", entry.adoptionCount, { count: format.number(entry.adoptionCount) }) }}</span>
      </div>
      <p
        v-if="entry.lockedAt && entry.lockReason"
        class="text-[0.9375rem] text-danger"
      >
        {{ t("marketplace.own.lockReason", { reason: entry.lockReason }) }}
      </p>
      <ol class="grid gap-2 border-t border-line pt-3">
        <li
          v-for="version in entry.versions"
          :key="version.id"
          class="grid gap-0.5"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ t("marketplace.card.version", { label: version.label }) }}</span>
            <StatusBadge :status="version.status" />
            <span class="meta">{{ t("marketplace.own.submittedAt", { date: format.date(version.submittedAt, "dateTime") }) }}</span>
          </div>
          <p
            v-if="version.status === 'REJECTED' && version.reviewReason"
            class="text-[0.9375rem] text-danger"
          >
            {{ t("marketplace.own.reviewReason", { reason: version.reviewReason }) }}
          </p>
          <p
            v-else-if="version.status === 'FAILED'"
            class="text-[0.9375rem] text-danger"
          >
            {{ failureText(version.failure) }}
          </p>
          <p
            v-else-if="version.status === 'IN_REVIEW'"
            class="text-[0.9375rem] text-ink-2"
          >
            {{ t("marketplace.own.inReview") }}
          </p>
        </li>
      </ol>
    </div>
  </article>
</template>

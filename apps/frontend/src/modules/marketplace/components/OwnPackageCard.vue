<script setup lang="ts">
/**
 * An own package with how it stands (in the marketplace, withdrawn, locked by the reviewers with
 * their reason) and every version with its review: being built, in review, approved, rejected with
 * the reviewers' reason, or failed. "Entfernen" beside the menu deletes it for good (`remove`, the
 * page asks first); the menu views it in the marketplace and submits a new version (not while one
 * is built or reviewed). An entry of the library (`library`) has no review: its versions read as
 * saved, its menu opens it in the library, saves a new version and publishes it in the marketplace
 * as a package of its own. The default slot takes controls of the package below its state (the
 * official area's "Beim Anlegen anbieten").
 */
import { toRefSegment } from "@dnd/contracts";
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { OwnPackage } from "../api";
import { packageKindIcon } from "../model";
import PackageCover from "./PackageCover.vue";

/** `target`: the campaign the library was opened for (`?ziel=`), kept when an entry opens. */
const props = defineProps<{ entry: OwnPackage; library?: boolean; target?: string | undefined }>();
const emit = defineEmits<{ remove: [entry: OwnPackage] }>();

// i18n-dynamic: marketplace.kinds.*, marketplace.own.failures.*
const { t } = useAppI18n();
const format = useFormat();

const cover = computed(() => props.entry.versions.find((version) => version.id === props.entry.listedVersionId)?.cover ?? props.entry.versions[0]?.cover ?? null);
const pending = computed(() => props.entry.versions.some((version) => version.status === "BUILDING" || version.status === "IN_REVIEW"));
const libraryMenu = computed<DropdownItem[]>(() => [
  ...(props.entry.listed
    ? [{ label: t("marketplace.library.view"), icon: "aktion-ansehen" as const, to: { name: "library-entry", params: { package: toRefSegment(props.entry.id) }, query: props.target ? { ziel: props.target } : {} } }]
    : []),
  ...(pending.value
    ? []
    : [{ label: t("marketplace.library.newVersion"), icon: "aktion-bearbeiten" as const, to: { name: "library-save", query: { paket: props.entry.id } }, track: "marketplace.library.newVersion" }]),
  ...(props.entry.listed
    ? [{ label: t("marketplace.library.publish"), icon: "nav-marketplace" as const, to: { name: "marketplace-publish", query: { aus: props.entry.id, zurueck: "/bibliothek" } }, track: "marketplace.library.publish" }]
    : []),
]);
const menu = computed<DropdownItem[]>(() => props.library ? libraryMenu.value : [
  ...(props.entry.listed
    ? [{ label: t("marketplace.own.view"), icon: "aktion-ansehen" as const, to: { name: "marketplace-package", params: { package: toRefSegment(props.entry.id) } } }]
    : []),
  ...(pending.value
    ? []
    : [{ label: t("marketplace.own.newVersion"), icon: "aktion-bearbeiten" as const, to: { name: "marketplace-publish", query: { paket: props.entry.id } }, track: "marketplace.own.newVersion" }]),
]);

const FAILURES = new Set(["campaignGone", "storage", "storageFull", "unexpected"]);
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
          <p
            v-if="entry.fromWorkbench"
            class="meta mt-1"
          >
            {{ t("marketplace.own.fromWorkbench") }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <BaseButton
            variant="ghost"
            size="sm"
            icon="aktion-loeschen"
            :aria-label="t('marketplace.own.removeLabel', { name: entry.title })"
            :data-track="library ? 'marketplace.library.remove' : 'marketplace.own.remove'"
            @click="emit('remove', entry)"
          >
            {{ t("marketplace.own.remove") }}
          </BaseButton>
          <DropdownMenu
            v-if="menu.length"
            :label="t('marketplace.own.actions', { name: entry.title })"
            :items="menu"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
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
        <template v-if="library" />
        <Badge
          v-else-if="entry.lockedAt"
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
        <span
          v-if="!library"
          class="meta num"
        >{{ t("marketplace.card.adoptions", entry.adoptionCount, { count: format.number(entry.adoptionCount) }) }}</span>
      </div>
      <p
        v-if="entry.lockedAt && entry.lockReason"
        class="text-[0.9375rem] text-danger"
      >
        {{ t("marketplace.own.lockReason", { reason: entry.lockReason }) }}
      </p>
      <slot />
      <ol class="grid gap-2 border-t border-line pt-3">
        <li
          v-for="version in entry.versions"
          :key="version.id"
          class="grid gap-0.5"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ t("marketplace.card.version", { label: version.label }) }}</span>
            <Badge
              v-if="library && version.status === 'APPROVED'"
              tone="ok"
              icon="ui-check"
            >
              {{ t("marketplace.library.savedVersionBadge") }}
            </Badge>
            <StatusBadge
              v-else
              :status="version.status"
            />
            <span class="meta">{{
              library
                ? t("marketplace.library.savedAt", { date: format.date(version.submittedAt, "dateTime") })
                : t("marketplace.own.submittedAt", { date: format.date(version.submittedAt, "dateTime") })
            }}</span>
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

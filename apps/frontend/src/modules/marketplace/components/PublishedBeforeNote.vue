<script setup lang="ts">
/**
 * While a new package is put together: the own packages that hold the campaign or some of the
 * chosen content already, each with „Neue Version veröffentlichen“ (`version`), so the same content
 * doesn't end up in several packages. Only a suggestion; a package with a version being built or
 * reviewed says that its next one has to wait.
 */
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { OwnPackage } from "../api";
import type { PublishedBefore } from "../publishing";

defineProps<{ matches: PublishedBefore[]; library?: boolean }>();
const emit = defineEmits<{ version: [entry: OwnPackage] }>();

const { t } = useAppI18n();
const format = useFormat();

function textOf({ entry, shared }: PublishedBefore): string {
  return entry.kind === "CAMPAIGN"
    ? t("marketplace.publish.before.campaign", { name: entry.title })
    : t("marketplace.publish.before.content", shared, { name: entry.title, count: format.number(shared) });
}
</script>

<template>
  <section
    v-if="matches.length"
    role="status"
    class="grid gap-3 rounded-control bg-warn-soft px-4 py-3 text-[0.9375rem]"
  >
    <div class="flex items-start gap-3">
      <Icon
        name="ui-alert"
        :size="20"
        class="mt-0.5 shrink-0 text-warn"
      />
      <div>
        <p class="font-semibold">
          {{ library ? t("marketplace.publish.before.titleLibrary") : t("marketplace.publish.before.title") }}
        </p>
        <p class="text-ink-2">
          {{ t("marketplace.publish.before.hint") }}
        </p>
      </div>
    </div>
    <ul class="grid gap-2">
      <li
        v-for="match in matches"
        :key="match.entry.id"
        class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-2"
      >
        <span class="min-w-0 flex-1 basis-60">{{ textOf(match) }}</span>
        <span
          v-if="match.pending"
          class="text-ink-2"
        >{{ t("marketplace.publish.before.pending") }}</span>
        <BaseButton
          v-else
          size="sm"
          icon="aktion-bearbeiten"
          :aria-label="t('marketplace.publish.before.versionLabel', { name: match.entry.title })"
          data-track="marketplace.publish.versionInstead"
          @click="emit('version', match.entry)"
        >
          {{ t("marketplace.publish.before.version") }}
        </BaseButton>
      </li>
    </ul>
  </section>
</template>

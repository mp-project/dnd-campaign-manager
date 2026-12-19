<script setup lang="ts">
/**
 * The licences of content as a small foldable note: their names in the line, unfolded whom to name,
 * what the licence allows and where it is written. The SRD's attribution is the prescribed text.
 * `count` (packages) says how many pieces of content carry each one; the default slot takes what
 * may be done with the note (stating another licence).
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { type ContentLicense, isSrdLicense, licenseAddress } from "@/core/content/license";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import LinkedPlainText from "./LinkedPlainText.vue";

const props = defineProps<{ licenses: readonly (ContentLicense & { count?: number })[] }>();

// i18n-dynamic: common.license.names.*, common.license.allows.*, common.license.srd.*
const { t } = useAppI18n();
const format = useFormat();
const names = computed(() => format.list([...new Set(props.licenses.map((license) => t(`common.license.names.${license.code}`)))]));
const adapted = computed(() => props.licenses.some((license) => isSrdLicense(license.code)));
</script>

<template>
  <details class="license-note rounded-control border border-line bg-parchment-sunk/60 text-[0.8125rem] text-ink-2">
    <summary class="flex cursor-pointer items-center gap-2 rounded-control px-3 py-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary">
      <Icon
        name="ui-info"
        :size="16"
        class="shrink-0"
      />
      <span class="min-w-0 flex-1">{{ t("common.license.line", { names }) }}</span>
      <Icon
        name="ui-chevron-down"
        :size="16"
        class="marker shrink-0"
      />
    </summary>
    <div class="grid gap-2.5 border-t border-line px-3 py-2.5">
      <div
        v-for="license in licenses"
        :key="`${license.code}:${license.attribution}`"
      >
        <p
          v-if="licenses.length > 1 || license.count"
          class="font-semibold text-ink"
        >
          {{ t(`common.license.names.${license.code}`) }}
          <span
            v-if="license.count"
            class="num font-normal text-ink-2"
          >· {{ t("common.license.contents", license.count, { count: format.number(license.count) }) }}</span>
        </p>
        <p v-if="license.code === 'SRD_5_1' || license.code === 'SRD_5_2_1'">
          <LinkedPlainText :text="t(`common.license.srd.${license.code}`)" />
        </p>
        <template v-else>
          <p
            v-if="license.attribution"
            class="whitespace-pre-line text-ink"
          >
            <LinkedPlainText :text="license.attribution" />
          </p>
          <p>{{ t(`common.license.allows.${license.code}`) }}</p>
          <p v-if="licenseAddress(license.code)">
            <LinkedPlainText :text="licenseAddress(license.code) ?? ''" />
          </p>
        </template>
      </div>
      <p v-if="adapted">
        {{ t("common.license.adapted") }}
      </p>
      <slot />
    </div>
  </details>
</template>

<style scoped>
summary {
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

.marker {
  transition: transform var(--duration-base, 200ms);
}

.license-note[open] .marker {
  transform: rotate(180deg);
}

@media (prefers-reduced-motion: reduce) {
  .marker {
    transition: none;
  }
}
</style>

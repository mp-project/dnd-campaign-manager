<script setup lang="ts">
/**
 * Asks before the reader leaves for another site: the full address with its domain set apart, so a
 * look-alike (`xn--…` punycode is shown as such) is visible before following it. Opens the page in
 * a new tab without access to this one. One instance in App.vue (`confirmExternalLink`).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useAppI18n } from "@/core/i18n";
import { closeExternalLink, externalLink } from "@/core/ui/externalLink";

const { t } = useAppI18n();

const open = computed({
  get: () => externalLink.href !== null,
  set: (value: boolean) => {
    if (!value) closeExternalLink();
  },
});

/** The address in three parts; the host comes from the URL parser, so it is punycode for IDNs. */
const parts = computed(() => {
  if (!externalLink.href) return null;
  const url = new URL(externalLink.href);
  const rest = `${url.pathname === "/" ? "" : url.pathname}${url.search}${url.hash}`;
  return { scheme: `${url.protocol}//`, host: url.host, rest };
});

function follow(): void {
  const href = externalLink.href;
  closeExternalLink();
  if (href) window.open(href, "_blank", "noopener,noreferrer");
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('common.externalLink.title')"
    width="520px"
  >
    <div class="flex flex-col gap-3">
      <p>{{ t("common.externalLink.text") }}</p>
      <p
        v-if="parts"
        class="rounded-control border border-line bg-parchment-sunk px-3 py-2 font-mono text-sm break-all text-ink-2"
        data-testid="external-address"
      >
        <span>{{ parts.scheme }}</span><strong class="text-heading">{{ parts.host }}</strong><span>{{ parts.rest }}</span>
      </p>
      <p class="meta">
        {{ t("common.externalLink.hint") }}
      </p>
    </div>
    <template #footer>
      <BaseButton
        variant="ghost"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="ui-link"
        @click="follow"
      >
        {{ t("common.externalLink.open") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

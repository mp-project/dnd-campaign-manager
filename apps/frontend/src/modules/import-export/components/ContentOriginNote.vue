<script setup lang="ts">
/**
 * Where a piece of content came from, as a line above its body in dialogs and peeks: the official
 * package or a marketplace package with the version taken over, and for game master and editors
 * whether it was changed in the campaign since. Content made in the campaign shows nothing.
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import { useOriginText } from "../originText";
import { useContentOrigins } from "../origins";

const props = defineProps<{ campaignId: string | null | undefined; assetId: string }>();

const { t } = useAppI18n();
const text = useOriginText();
const origins = useContentOrigins(() => props.campaignId, () => [props.assetId]);
const origin = computed(() => origins.of(props.assetId));
const official = computed(() => origin.value?.source.kind === "OFFICIAL");
</script>

<template>
  <p
    v-if="origin"
    class="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.875rem] text-ink-2"
  >
    <Icon
      :name="official ? 'nav-regelwerk' : 'nav-marketplace'"
      :size="16"
      class="shrink-0 text-earth"
    />
    <span>{{ text.from(origin) }}</span>
    <Badge
      v-if="origin.changed"
      tone="warn"
    >
      {{ t("import-export.origin.changed") }}
    </Badge>
  </p>
</template>

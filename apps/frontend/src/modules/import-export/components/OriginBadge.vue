<script setup lang="ts">
/**
 * The small mark of taken-over content in lists: official or from a marketplace package; the whole
 * origin (package, version, changed here) as its tooltip and accessible name.
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { ContentOrigin } from "../api";
import { useOriginText } from "../originText";

const props = defineProps<{ origin: ContentOrigin }>();

const { t } = useAppI18n();
const text = useOriginText();
const label = computed(() => (props.origin.source.kind === "OFFICIAL" ? t("import-export.origin.official") : t("import-export.origin.package")));
</script>

<template>
  <Badge
    :tone="origin.changed ? 'warn' : 'outline'"
    :icon="origin.source.kind === 'OFFICIAL' ? 'nav-regelwerk' : 'nav-marketplace'"
    :title="text.full(origin)"
    :aria-label="text.full(origin)"
  >
    {{ label }}<template v-if="origin.changed">
      · {{ t("import-export.origin.changedShort") }}
    </template>
  </Badge>
</template>

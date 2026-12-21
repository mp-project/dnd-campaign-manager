<script setup lang="ts">
/** Ritual and concentration of a spell. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { SpellListItem } from "../api";

defineProps<{ entry: Pick<SpellListItem, "isRitual" | "requiresConcentration"> }>();
const { t } = useAppI18n();
</script>

<template>
  <Badge
    v-if="entry.isRitual"
    tone="outline"
    icon="orig-buch"
  >
    {{ t("spells.ritual") }}
  </Badge>
  <Badge
    v-if="entry.requiresConcentration"
    tone="outline"
    icon="ui-target"
  >
    {{ t("spells.concentration") }}
  </Badge>
</template>

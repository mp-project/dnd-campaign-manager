<script setup lang="ts">
/** Rarity, attunement and magic of an item. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";

import type { ItemListItem } from "../api";
import { ATTUNEMENT_LABEL, ATTUNEMENT_REQUIRED, ITEM_RARITY_TONE } from "../model";

defineProps<{ entry: Pick<ItemListItem, "rarity" | "attunementMode" | "isMagical" | "category"> }>();
// i18n-dynamic: items.rarities.*
const { t } = useAppI18n();
</script>

<template>
  <Badge
    v-if="entry.rarity"
    :tone="ITEM_RARITY_TONE[entry.rarity]"
  >
    {{ t(`items.rarities.${entry.rarity}`) }}
  </Badge>
  <Badge
    v-if="entry.attunementMode === ATTUNEMENT_REQUIRED"
    tone="outline"
    icon="ui-sparkle"
  >
    {{ t(ATTUNEMENT_LABEL) }}
  </Badge>
  <Badge
    v-if="entry.isMagical && entry.category !== 'MAGIC_ITEM'"
    tone="violet"
  >
    {{ t("items.dialog.magical") }}
  </Badge>
</template>

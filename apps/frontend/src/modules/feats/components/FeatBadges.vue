<script setup lang="ts">
/** Category, lowest level and repeatability of a feat. Shared by its overview and the head of its editor. */
import Badge from "@/components/base/Badge.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { FeatDetail } from "../api";
import { useFeatFormat } from "../format";
import { FEAT_CATEGORY_TONE } from "../model";

defineProps<{ entry: Pick<FeatDetail, "category" | "minimumCharacterLevel" | "repeatability"> }>();
// i18n-dynamic: feats.categories.*
const { t } = useAppI18n();
const { number } = useFormat();
const format = useFeatFormat();
</script>

<template>
  <Badge :tone="FEAT_CATEGORY_TONE[entry.category]">
    {{ t(`feats.categories.${entry.category}`) }}
  </Badge>
  <Badge
    v-if="entry.minimumCharacterLevel"
    tone="outline"
    icon="ui-star"
  >
    {{ t("feats.fromLevel", { level: number(entry.minimumCharacterLevel) }) }}
  </Badge>
  <Badge
    v-if="entry.repeatability.mode !== 'ONCE'"
    tone="sand"
    icon="ui-refresh"
  >
    {{ format.repeatability(entry.repeatability) }}
  </Badge>
</template>

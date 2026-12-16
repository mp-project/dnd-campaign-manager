<script setup lang="ts">
/**
 * A package's cover from its signed link, else the sign of its kind on navy. A link that stopped
 * working (expired while the page stood) reloads the marketplace's queries once for fresh links.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import { globalKey, meKey } from "@/core/api/queryClient";

import type { PackageCover, PackageKind } from "../api";
import { packageKindIcon } from "../model";

const props = withDefaults(defineProps<{ cover: PackageCover; kind: PackageKind; alt: string; iconSize?: number }>(), { iconSize: 48 });

const queryClient = useQueryClient();
const failed = ref(false);
let renewed = false;
watch(
  () => props.cover?.url,
  () => {
    failed.value = false;
  },
);

function onError(): void {
  failed.value = true;
  if (renewed) return;
  renewed = true;
  void queryClient.invalidateQueries({ queryKey: globalKey("marketplace") });
  void queryClient.invalidateQueries({ queryKey: meKey("marketplace") });
}
</script>

<template>
  <div class="flex items-center justify-center overflow-hidden rounded-[6px] bg-navy-900 text-gold">
    <img
      v-if="cover && !failed"
      :src="cover.url"
      :alt="alt"
      class="h-full w-full object-cover"
      loading="lazy"
      @error="onError"
    >
    <Icon
      v-else
      :name="packageKindIcon(kind)"
      :size="iconSize"
      aria-hidden="true"
    />
  </div>
</template>

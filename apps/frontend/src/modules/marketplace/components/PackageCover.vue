<script setup lang="ts">
/**
 * A package's cover from its signed link, else a crest: the sign of its kind (or `icon`) in a gold
 * ring on navy, so a package without pictures never shows an empty area. A link that stopped
 * working (expired while the page stood) reloads the marketplace's queries once for fresh links.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import { globalKey, meKey } from "@/core/api/queryClient";

import type { IconName } from "@/components/base/iconNames";

import type { PackageCover, PackageKind } from "../api";
import { packageKindIcon } from "../model";

const props = withDefaults(
  defineProps<{ cover: PackageCover | undefined; kind: PackageKind; alt: string; iconSize?: number; icon?: IconName | undefined }>(),
  { iconSize: 48, icon: undefined },
);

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
  <div class="package-cover overflow-hidden rounded-[6px]">
    <img
      v-if="cover && !failed"
      :src="cover.url"
      :alt="alt"
      class="h-full w-full object-cover"
      loading="lazy"
      @error="onError"
    >
    <div
      v-else
      class="package-crest"
      aria-hidden="true"
    >
      <span class="package-crest-ring"><Icon
        :name="icon ?? packageKindIcon(kind)"
        :size="iconSize"
      /></span>
    </div>
  </div>
</template>

<style scoped>
.package-crest {
  display: flex;
  height: 100%;
  width: 100%;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 40%, var(--color-navy-800), var(--color-navy-950) 75%);
}

.package-crest-ring {
  display: flex;
  aspect-ratio: 1;
  height: 72%;
  max-height: 7.5rem;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--color-gold);
  border-radius: 999px;
  box-shadow: 0 0 0 4px var(--color-navy-950), 0 0 0 5px var(--color-gold-soft);
  color: var(--color-gold-light);
}
</style>

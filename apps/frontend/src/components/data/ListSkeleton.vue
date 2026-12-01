<script setup lang="ts">
/** Skeleton of a list of people or entries: `rows` rows with avatar (unless `noAvatar`), two lines and a chip on the right. */
import Skeleton from "@/components/base/Skeleton.vue";

withDefaults(defineProps<{ rows?: number; noAvatar?: boolean; noChip?: boolean }>(), { rows: 4 });
</script>

<template>
  <ul
    class="flex flex-col divide-y divide-line"
    aria-hidden="true"
  >
    <li
      v-for="index in rows"
      :key="index"
      class="flex items-center gap-3 py-3"
    >
      <Skeleton
        v-if="!noAvatar"
        shape="circle"
        size="2.5rem"
      />
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton :width="index % 2 ? '55%' : '40%'" />
        <Skeleton width="30%" />
      </div>
      <Skeleton
        v-if="!noChip"
        shape="chip"
        width="6rem"
        height="1.75rem"
      />
    </li>
  </ul>
</template>

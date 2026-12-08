<script setup lang="ts">
/** Skeleton of one `GridCard`: icon or round picture, title, a badge row and `lines` of text. */
import Skeleton from "@/components/base/Skeleton.vue";

withDefaults(defineProps<{ lines?: number; badges?: number }>(), { lines: 2, badges: 1 });
</script>

<template>
  <div
    class="card flex flex-col gap-3 p-4"
    aria-hidden="true"
  >
    <div class="flex items-start gap-3">
      <Skeleton
        shape="circle"
        size="2.25rem"
      />
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton
          shape="heading"
          width="70%"
          height="1.25rem"
        />
        <div
          v-if="badges"
          class="flex gap-2"
        >
          <Skeleton
            v-for="index in badges"
            :key="index"
            shape="chip"
            width="5rem"
            height="1.5rem"
          />
        </div>
      </div>
    </div>
    <Skeleton :lines="lines" />
  </div>
</template>

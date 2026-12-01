<script setup lang="ts">
/** Skeleton of the dashboard's campaigns: a section title and `count` `CampaignCard`s in the same grid and size. */
import Skeleton from "@/components/base/Skeleton.vue";

withDefaults(defineProps<{ count?: number }>(), { count: 4 });
</script>

<template>
  <div aria-hidden="true">
    <Skeleton
      shape="heading"
      width="12rem"
      class="mb-3"
    />
    <div class="grid gap-3 md:grid-cols-2 md:gap-4">
      <div
        v-for="index in count"
        :key="index"
        class="card flex h-full gap-3 p-2 md:flex-col md:gap-0 md:p-1.5"
      >
        <Skeleton
          shape="block"
          tone="navy"
          class="h-[88px]! w-[112px]! shrink-0 rounded-[6px]! sm:w-[140px]! md:h-[124px]! md:w-full!"
        />
        <div class="flex min-w-0 flex-1 flex-col gap-2 md:px-3 md:pt-2.5 md:pb-2">
          <Skeleton
            shape="heading"
            width="75%"
            height="1.25rem"
          />
          <div class="flex flex-wrap gap-1.5">
            <Skeleton
              shape="chip"
              width="6rem"
              height="1.5rem"
            />
            <Skeleton
              shape="chip"
              width="5rem"
              height="1.5rem"
            />
          </div>
          <Skeleton width="40%" />
        </div>
      </div>
    </div>
  </div>
</template>

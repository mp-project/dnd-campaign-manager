<script setup lang="ts">
/**
 * Skeleton of the notes: a result line and `count` `NoteCard`s in the list's grid, or with `list`
 * the player's one-column list.
 */
import Skeleton from "@/components/base/Skeleton.vue";

withDefaults(defineProps<{ count?: number; list?: boolean }>(), { count: 6 });
</script>

<template>
  <div aria-hidden="true">
    <Skeleton
      v-if="!list"
      width="6rem"
      class="mb-3"
    />
    <ul :class="list ? 'flex flex-col gap-3' : 'grid gap-3 md:grid-cols-2 xl:grid-cols-3'">
      <li
        v-for="index in count"
        :key="index"
        class="card flex flex-col gap-3 p-4"
      >
        <div class="flex items-center gap-2">
          <Skeleton
            shape="circle"
            size="1.25rem"
          />
          <Skeleton
            shape="heading"
            :width="index % 2 ? '60%' : '45%'"
            height="1.25rem"
          />
        </div>
        <div class="flex gap-2">
          <Skeleton
            shape="chip"
            width="4.5rem"
            height="1.5rem"
          />
          <Skeleton
            shape="chip"
            width="6.5rem"
            height="1.5rem"
          />
        </div>
        <Skeleton :lines="2" />
        <Skeleton
          v-if="!list"
          width="35%"
        />
      </li>
    </ul>
  </div>
</template>

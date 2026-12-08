<script setup lang="ts">
/**
 * Skeleton of a form page or editor while its data loads: a card with `fields` label + input pairs
 * (`textarea` makes the last one tall) and, unless `noFooter`, the footer buttons. Inside an
 * `EditorDrawer` pass `bare` (no card around it).
 */
import Skeleton from "@/components/base/Skeleton.vue";

withDefaults(defineProps<{ fields?: number; textarea?: boolean; bare?: boolean; noFooter?: boolean }>(), { fields: 3 });
</script>

<template>
  <div :class="!bare && 'card p-4 md:p-5'">
    <div class="flex flex-col gap-5">
      <div
        v-for="index in fields"
        :key="index"
        class="flex flex-col gap-2"
      >
        <Skeleton :width="index % 2 ? '7rem' : '9rem'" />
        <Skeleton
          shape="block"
          :height="textarea && index === fields ? '8rem' : '2.875rem'"
          class="rounded-control!"
        />
      </div>
    </div>
    <div
      v-if="!noFooter"
      class="mt-6 flex gap-3 border-t border-line pt-4 md:justify-end"
    >
      <Skeleton
        shape="chip"
        width="9rem"
      />
      <Skeleton
        shape="chip"
        width="13rem"
      />
    </div>
  </div>
</template>

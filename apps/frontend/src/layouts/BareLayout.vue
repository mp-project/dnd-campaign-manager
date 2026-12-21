<script setup lang="ts">
/** Pages without navigation (start page, sign-in, not found): parchment only. */
import { ref } from "vue";

import { usePublicPageMotion } from "@/core/motion/usePageMotion";

const root = ref<HTMLElement>();
usePublicPageMotion(root);
</script>

<template>
  <div
    ref="root"
    class="parchment on-parchment min-h-dvh"
  >
    <RouterView />
  </div>
</template>

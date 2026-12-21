<script setup lang="ts">
/** Plain text whose web addresses are links that ask before leaving (`confirmExternalLink`). */
import { computed } from "vue";

import { partsWithLinks } from "@/core/content/license";
import { confirmExternalLink } from "@/core/ui/externalLink";

const props = defineProps<{ text: string }>();
const parts = computed(() => partsWithLinks(props.text));
</script>

<template>
  <span class="break-words">
    <template
      v-for="(part, index) in parts"
      :key="index"
    >
      <a
        v-if="part.href"
        :href="part.href"
        rel="noopener noreferrer"
        class="underline decoration-line-strong underline-offset-4 hover:text-brand hover:decoration-current"
        @click.prevent="confirmExternalLink(part.href)"
      >{{ part.text }}</a>
      <template v-else>{{ part.text }}</template>
    </template>
  </span>
</template>

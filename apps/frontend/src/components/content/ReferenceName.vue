<script setup lang="ts">
/**
 * The name of referenced content in a dialog: a link-like button where the viewer may open it
 * (`useContentReferences().openerOf`, over what is open), else plain text (content of a kind
 * nothing shows yet, or what the viewer can't read, already named "Nicht verfügbarer Inhalt").
 */
defineProps<{ name: string; open?: (() => void) | null }>();
</script>

<template>
  <button
    v-if="open"
    type="button"
    class="text-left underline decoration-line-strong underline-offset-4 hover:text-brand hover:decoration-current"
    data-track="content.reference.open"
    @click="open()"
  >
    {{ name }}
  </button>
  <span v-else>{{ name }}</span>
</template>

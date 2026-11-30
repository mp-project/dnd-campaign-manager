<script setup lang="ts">
/** Renders what the modules add to one place of the shells (`FrontendModule.shell`). */
import type { ShellSlot } from "@/core/modules";
import { useShellParts } from "@/core/ui/shellParts";

const props = defineProps<{ place: ShellSlot }>();
const parts = useShellParts(props.place);
</script>

<template>
  <component
    :is="part"
    v-for="(part, index) in parts"
    :key="index"
  />
</template>

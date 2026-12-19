<script setup lang="ts">
/** The cover of the package a letter is about: of the version it names, else its newest one. */
import { computed } from "vue";

import type { LetterSubject } from "@/core/letters";

import { useLetterPackage } from "../letter";
import PackageCover from "./PackageCover.vue";

const props = defineProps<{ letter: LetterSubject; large?: boolean }>();

const { entry, version } = useLetterPackage(() => props.letter);
const cover = computed(() => version.value?.cover ?? entry.value?.versions[0]?.cover ?? null);
</script>

<template>
  <PackageCover
    :cover="cover"
    :kind="entry?.kind ?? 'CONTENT'"
    alt=""
    :icon-size="large ? 48 : 24"
  />
</template>

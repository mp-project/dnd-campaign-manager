<script setup lang="ts">
/** The day of the session a letter is about: as it is now, else as the letter told it; struck out once cancelled. */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import type { LetterSubject } from "@/core/letters";

import { sessionQuery } from "../queries";
import SessionDateSheet from "./SessionDateSheet.vue";

const props = defineProps<{ letter: LetterSubject; large?: boolean }>();

const query = useQuery(
  computed(() => ({
    ...sessionQuery(props.letter.campaignId ?? "", props.letter.subjectId ?? ""),
    enabled: !!props.letter.campaignId && !!props.letter.subjectId,
  })),
);
const cancelled = computed(() => props.letter.kind === "SESSION_CANCELLED" || query.data.value?.state === "CANCELLED");
const startsAt = computed(() => query.data.value?.startsAt ?? String(props.letter.params.startsAt ?? ""));
</script>

<template>
  <span class="flex items-center justify-center">
    <SessionDateSheet
      :starts-at="startsAt"
      :highlight="!cancelled"
      :struck="cancelled"
      :large="large"
    />
  </span>
</template>

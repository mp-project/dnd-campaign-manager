<script setup lang="ts">
/** The current scene, or free play without one. */
import CurrentScene from "../components/CurrentScene.vue";
import FreePlay from "../components/FreePlay.vue";
import type { ChapterEmits, ChapterProps } from "./chapterProps";

defineProps<ChapterProps>();
const emit = defineEmits<ChapterEmits>();
</script>

<template>
  <CurrentScene
    v-if="table.scene"
    :campaign-id="campaignId"
    :table="table"
    :scene="table.scene"
    :actions="actions"
    :flagged="flagged"
    :light="light"
    @pick="emit('pick')"
    @enter="(place) => emit('enter', place)"
  />
  <FreePlay
    v-else
    :campaign-id="campaignId"
    :table="table"
    :session="session"
    :actions="actions"
    @pick="emit('pick')"
  />
</template>

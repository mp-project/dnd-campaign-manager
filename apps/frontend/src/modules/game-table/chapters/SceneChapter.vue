<script setup lang="ts">
/** What the players' board shows, then the current scene, or free play without one. */
import BoardStatus from "../components/BoardStatus.vue";
import CurrentScene from "../components/CurrentScene.vue";
import FreePlay from "../components/FreePlay.vue";
import type { ChapterEmits, ChapterProps } from "./chapterProps";

defineProps<ChapterProps>();
const emit = defineEmits<ChapterEmits>();
</script>

<template>
  <BoardStatus
    v-if="table.board?.assetId !== table.scene?.sectionAssetId"
    :board="table.board"
    :actions="actions"
  />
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

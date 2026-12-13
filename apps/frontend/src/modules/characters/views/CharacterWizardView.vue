<script setup lang="ts">
/** The wizard for a new character over the list (`…/charaktere/neu`); saving opens its sheet. */
import { computed } from "vue";
import { useRoute } from "vue-router";

import { useCurrentCampaign } from "@/core/campaign/campaign";

import CharacterWizard from "../components/CharacterWizard.vue";
import { listRouteName, sheetRoute } from "../routes";

const route = useRoute();
const { segment } = useCurrentCampaign();
const area = computed(() => (route.meta.area === "player" ? "player" : "campaign"));
const closeTo = computed(() => ({ name: listRouteName(area.value), params: { campaign: segment.value ?? "" }, query: route.query }));
</script>

<template>
  <CharacterWizard
    :close-to="closeTo"
    :saved-to="(id) => sheetRoute(area, segment ?? '', id)"
  />
</template>

<script setup lang="ts">
/** Choices of a build, each answered into the builder. Every one carries an id to be scrolled to (`choiceAnchor`). */
import type { CharacterChoice } from "../api";
import { allocationOf, answersOf } from "../build";
import type { CharacterBuilder } from "../characterBuild";
import { choiceAnchor } from "../wizardSteps";
import ChoiceField from "./ChoiceField.vue";

defineProps<{ builder: CharacterBuilder; campaignId: string; choices: readonly CharacterChoice[] }>();
</script>

<template>
  <ChoiceField
    v-for="choice in choices"
    :id="choiceAnchor(choice)"
    :key="choice.id"
    :choice="choice"
    :campaign-id="campaignId"
    :source-name="builder.sourceName(choice)"
    :selected="answersOf(builder.build, choice)"
    :allocation="choice.allocation ? allocationOf(builder.build, choice) : undefined"
    :disabled="builder.stale"
    @answer="builder.answer(choice, $event)"
    @allocate="builder.distribute(choice, $event)"
  />
</template>

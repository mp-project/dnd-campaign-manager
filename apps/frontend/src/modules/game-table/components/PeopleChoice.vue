<script setup lang="ts">
/** Who sits at the table: the campaign's players first, then the other members, each to tick, with the character they play. */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { charactersQuery } from "@/modules/characters/queries";
import { useParticipantNames } from "@/modules/sessions/participants";

const chosen = defineModel<string[]>({ required: true });
const props = defineProps<{ campaignId: string }>();

const names = useParticipantNames(() => props.campaignId);
const characters = useCampaignQuery(() => props.campaignId, (id) => charactersQuery(id));
const people = computed(() => {
  const known = names.members.value.map(({ userId, name }) => ({ userId, name }));
  const former = chosen.value.filter((id) => !known.some((member) => member.userId === id)).map((userId) => ({ userId, name: names.nameOf(userId) }));
  return [...known, ...former].map((person) => ({
    ...person,
    plays: (characters.data.value ?? []).filter((row) => row.playerId === person.userId).map((row) => row.name).join(", "),
  }));
});

function toggle(userId: string, present: boolean): void {
  const rest = chosen.value.filter((id) => id !== userId);
  chosen.value = present ? [...rest, userId] : rest;
}
</script>

<template>
  <div class="grid gap-x-4 md:grid-cols-2">
    <CheckBox
      v-for="person in people"
      :key="person.userId"
      :model-value="chosen.includes(person.userId)"
      :label="person.name"
      :description="person.plays || undefined"
      @update:model-value="(present: boolean) => toggle(person.userId, present)"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * A character's short view (dialog of a fellow player's character, peeks of mentions, pinned
 * windows of `PLAYER_CHARACTER`): portrait, player, species, background, classes with level and
 * the summary, what the group's view tells everybody. Whoever gets the whole sheet (its player,
 * game master, editors) finds the way to it.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n, useGlossary } from "@/core/i18n";

import { membersQuery } from "@/modules/campaign-memberships/queries";

import { classLineOf } from "../model";
import { useCharacterPortraits } from "../portraits";
import { charactersQuery } from "../queries";
import { sheetRoute } from "../routes";
import CharacterPortrait from "./CharacterPortrait.vue";

const props = defineProps<{ campaignId: string; characterId: string }>();

const { t } = useAppI18n();
const route = useRoute();
const { term } = useGlossary();
const edition = useCampaignEdition();
const characters = useCampaignQuery(() => props.campaignId, (id) => charactersQuery(id));
const members = useCampaignQuery(() => props.campaignId, membersQuery);
const character = computed(() => characters.data.value?.find((row) => row.id === props.characterId) ?? null);
const portraitOf = useCharacterPortraits(
  computed(() => props.campaignId),
  computed(() => (character.value ? [character.value.assetId] : [])),
);
const playerName = computed(() => {
  const id = character.value?.playerId;
  if (!id) return t("characters.noPlayer");
  return members.data.value?.data.find((member) => member.userId === id)?.displayName ?? t("characters.unknownPlayer");
});
const classes = computed(() => (character.value ? classLineOf(character.value) : ""));
const sheet = computed(() =>
  character.value?.view === "FULL"
    ? sheetRoute(route.meta.area === "player" ? "player" : "campaign", route.params.campaign as string, character.value.id)
    : null,
);
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="characters.isPending.value">
      <template #skeleton>
        <div class="flex items-center gap-4">
          <Skeleton
            shape="block"
            width="10rem"
            height="10rem"
            class="shrink-0"
          />
          <Skeleton
            shape="text"
            :lines="3"
          />
        </div>
      </template>
      <InfoNote
        v-if="characters.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(characters.error.value)) }}
      </InfoNote>
      <div
        v-else-if="character"
        class="grid gap-4"
      >
        <div class="flex flex-col gap-4 @md:flex-row @md:items-center">
          <CharacterPortrait
            :campaign-id="campaignId"
            :name="character.name"
            :cover="portraitOf(character.assetId)"
            :size="160"
            zoomable
            variant="display"
            :alt="character.name"
          />
          <dl class="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt class="label">
              {{ t("characters.columns.player") }}
            </dt>
            <dd>{{ playerName }}</dd>
            <template v-if="classes">
              <dt class="label">
                {{ t("characters.columns.classes") }}
              </dt>
              <dd>{{ classes }}</dd>
            </template>
            <template v-if="character.species">
              <dt class="label">
                {{ term("species", edition) }}
              </dt>
              <dd>{{ character.species.name }}</dd>
            </template>
            <template v-if="character.background">
              <dt class="label">
                {{ t("characters.content.background") }}
              </dt>
              <dd>{{ character.background.name }}</dd>
            </template>
            <dt class="label">
              {{ t("characters.columns.level") }}
            </dt>
            <dd class="num">
              {{ character.level || "–" }}
            </dd>
          </dl>
        </div>
        <p
          v-if="character.summary"
          class="text-ink-2"
        >
          {{ character.summary }}
        </p>
        <div v-if="sheet">
          <BaseButton
            icon="nav-mein-charakter"
            :to="sheet"
          >
            {{ t("characters.content.openSheet") }}
          </BaseButton>
        </div>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<script setup lang="ts">
/**
 * "Die Gruppe" on the player view's overview: the game master first, then the other members, each
 * with the names of their characters; the link leads to the group page.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import Avatar from "@/components/base/Avatar.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { initialsOf } from "@/core/ui/initials";
import { membersQuery } from "@/modules/campaign-memberships/queries";

import { charactersQuery } from "../queries";
import { listRouteName } from "../routes";

const props = defineProps<{ campaignId: string }>();

const { t } = useAppI18n();
const { list } = useFormat();
const route = useRoute();
const me = useMe();
const members = useCampaignQuery(() => props.campaignId, membersQuery);
const characters = useCampaignQuery(() => props.campaignId, (id) => charactersQuery(id));

const rows = computed(() => {
  const active = (members.data.value?.data ?? []).filter((member) => !("status" in member) || member.status === "ACTIVE");
  const namesOf = (userId: string) =>
    (characters.data.value ?? [])
      .filter((row) => row.playerId === userId && (row.view !== "FULL" || row.status !== "ARCHIVED"))
      .map((row) => row.name)
      .sort((a, b) => a.localeCompare(b));
  return [...active]
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.displayName.localeCompare(b.displayName))
    .map((member) => ({
      userId: member.userId,
      name: member.displayName,
      own: member.userId === me.data.value?.id,
      note: member.isOwner ? t("characters.group.gameMaster") : list(namesOf(member.userId)) || t("characters.group.noCharacter"),
    }));
});
const groupRoute = computed(() => ({
  name: listRouteName(route.meta.area === "player" ? "player" : "campaign"),
  params: { campaign: route.params.campaign as string },
}));
</script>

<template>
  <SectionCard
    :title="t('characters.group.title')"
    icon="nav-gruppe"
  >
    <template #header-actions>
      <BaseButton
        variant="ghost"
        size="sm"
        :to="groupRoute"
      >
        {{ t("characters.group.open") }}
      </BaseButton>
    </template>
    <SkeletonSwitch
      v-if="members.isPending.value"
      loading
    >
      <template #skeleton>
        <ListSkeleton
          :rows="3"
          no-chip
        />
      </template>
    </SkeletonSwitch>
    <InfoNote
      v-else-if="members.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(members.error.value)) }}
    </InfoNote>
    <ul
      v-else
      class="flex flex-col gap-2"
    >
      <li
        v-for="row in rows"
        :key="row.userId"
        class="flex items-center gap-3"
      >
        <Avatar
          :initials="initialsOf(row.name)"
          :size="36"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold text-heading">
            {{ row.name }}<span
              v-if="row.own"
              class="meta ml-1 font-normal"
            >{{ t("characters.group.you") }}</span>
          </span>
          <span class="meta block truncate">{{ row.note }}</span>
        </span>
      </li>
    </ul>
  </SectionCard>
</template>

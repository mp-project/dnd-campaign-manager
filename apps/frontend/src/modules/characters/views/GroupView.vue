<script setup lang="ts">
/**
 * "Gruppe" of the player view (`/k/<campaign>/spiel/charaktere`): the players with their
 * characters, the game master (and editors) beside them. A player's own character opens its sheet,
 * a fellow player's its short view as a dialog (`CharacterContent`). Characters without a player
 * (prepared by the game master) aren't the group's and stay out. Desktop: one table, a player's
 * characters in rows below their name; mobile: a card per player. "Charakter erstellen" opens the
 * wizard over the page (`…/neu`).
 */
import { computed } from "vue";

import Avatar from "@/components/base/Avatar.vue";
import Badge from "@/components/base/Badge.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useMe } from "@/core/auth/session";
import { campaignHomePath, useCampaignEdition, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { initialsOf } from "@/core/ui/initials";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import type { CharacterListItem } from "../api";
import CharacterPortrait from "../components/CharacterPortrait.vue";
import { classLineOf } from "../model";
import { useCharacterPortraits } from "../portraits";
import { charactersQuery } from "../queries";
import { newRouteName, sheetRoute } from "../routes";

const { t } = useAppI18n();
const { term } = useGlossary();
const edition = useCampaignEdition();
const me = useMe();
const { can } = useCan();
const opener = useContentOpener();
const { campaign, campaignId, segment } = useCurrentCampaign();
const members = useCampaignQuery(campaignId, (id) => membersQuery(id));
const characters = useCampaignQuery(campaignId, (id) => charactersQuery(id));
const pending = computed(() => members.isPending.value || characters.isPending.value);
const failure = computed(() => members.error.value ?? characters.error.value ?? null);

type Member = { userId: string; displayName: string; role: string; isOwner: boolean };
const active = computed<Member[]>(() =>
  (members.data.value?.data ?? []).filter((member) => !("status" in member) || member.status === "ACTIVE"),
);
const charactersOf = (userId: string) =>
  (characters.data.value ?? [])
    .filter((row) => row.playerId === userId && (row.view !== "FULL" || row.status !== "ARCHIVED"))
    .sort((a, b) => a.name.localeCompare(b.name));

/** The players and anybody else who plays a character (the game master too), the signed-in one first. */
const players = computed(() =>
  active.value
    .filter((member) => (!member.isOwner && member.role === "PLAYER") || charactersOf(member.userId).length > 0)
    .map((member) => ({ ...member, own: member.userId === me.data.value?.id, characters: charactersOf(member.userId) }))
    .sort((a, b) => Number(b.own) - Number(a.own) || a.displayName.localeCompare(b.displayName)),
);
/** Game master first, then the editors who play no character. */
const leaders = computed(() =>
  active.value
    .filter((member) => member.isOwner || (member.role !== "PLAYER" && charactersOf(member.userId).length === 0))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.displayName.localeCompare(b.displayName)),
);
const characterCount = computed(() => players.value.reduce((sum, player) => sum + player.characters.length, 0));

const portraitOf = useCharacterPortraits(
  campaignId,
  computed(() => players.value.flatMap((player) => player.characters.map((row) => row.assetId))),
);
const breadcrumb = computed(() =>
  campaign.value ? [{ label: campaign.value.name, to: campaignHomePath(campaign.value) }, { label: t("characters.nav.group") }] : [],
);
const canCreate = computed(() => can("characters.create") && !campaign.value?.readOnly);
const createTo = computed(() => ({ name: newRouteName("player"), params: { campaign: segment.value ?? "" } }));

/** The whole sheet is its player's (and the game master's): those open it, the others its short view. */
const sheetOf = (row: CharacterListItem) => (row.view === "FULL" ? sheetRoute("player", segment.value ?? "", row.id) : null);
const peek = (row: CharacterListItem) => opener.open({ id: row.assetId, assetType: "PLAYER_CHARACTER" });
const levelOf = (row: CharacterListItem) => (row.level ? t("characters.own.level", { level: row.level }) : "");
const leaderNote = (member: Member) => (member.isOwner ? t("characters.group.gameMaster") : t("common.roles.EDITOR"));
</script>

<template>
  <ListPageHeader
    :title="t('characters.nav.group')"
    icon="nav-gruppe"
    :subtitle="t('characters.group.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="canCreate ? t('characters.create') : undefined"
    :create-to="createTo"
  />
  <CampaignReadOnlyNote class="mb-4" />

  <InfoNote
    v-if="failure"
    tone="danger"
  >
    {{ t(errorMessageKey(failure)) }}
  </InfoNote>
  <SkeletonSwitch
    v-else
    :loading="pending"
  >
    <template #skeleton>
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton
          shape="block"
          height="16rem"
        />
        <Skeleton
          shape="block"
          height="8rem"
        />
      </div>
    </template>

    <div class="mb-5 flex flex-wrap gap-2">
      <Badge tone="blue">
        {{ t("characters.stats.players", players.length, { count: players.length }) }}
      </Badge>
      <Badge tone="outline">
        {{ t("characters.stats.characters", characterCount, { count: characterCount }) }}
      </Badge>
    </div>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="min-w-0">
        <EmptyState
          v-if="players.length === 0"
          icon="nav-gruppe"
          :text="t('characters.group.noPlayers')"
        />
        <template v-else>
          <!-- Desktop: a player's characters in rows below their name. -->
          <div class="hidden overflow-hidden rounded-card border border-line bg-parchment-card/70 md:block">
            <table class="table">
              <caption class="sr-only">
                {{ t("characters.group.caption") }}
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    class="w-[30%]"
                  >
                    {{ t("characters.columns.player") }}
                  </th>
                  <th scope="col">
                    {{ t("characters.group.character") }}
                  </th>
                  <th scope="col">
                    {{ t("characters.columns.classes") }}
                  </th>
                  <th
                    scope="col"
                    class="hidden xl:table-cell"
                  >
                    {{ term("species", edition) }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <template
                  v-for="player in players"
                  :key="player.userId"
                >
                  <tr
                    v-for="(row, index) in player.characters.length ? player.characters : [null]"
                    :key="row?.id ?? `${player.userId}-none`"
                  >
                    <td
                      v-if="index === 0"
                      :rowspan="Math.max(1, player.characters.length)"
                      class="align-top"
                    >
                      <span class="flex items-center gap-3">
                        <Avatar
                          :initials="initialsOf(player.displayName)"
                          :size="44"
                        />
                        <span class="min-w-0">
                          <span class="block font-heading font-bold text-heading">
                            {{ player.displayName }}
                            <span
                              v-if="player.own"
                              class="ml-1 text-[0.875rem] font-normal text-ink-2"
                            >{{ t("characters.group.you") }}</span>
                          </span>
                          <span class="meta block">{{ t("characters.group.count", player.characters.length, { count: player.characters.length }) }}</span>
                        </span>
                      </span>
                    </td>
                    <template v-if="row">
                      <td>
                        <span class="flex items-center gap-3">
                          <CharacterPortrait
                            v-if="campaignId"
                            :campaign-id="campaignId"
                            :name="row.name"
                            :cover="portraitOf(row.assetId)"
                            :size="40"
                          />
                          <RouterLink
                            v-if="sheetOf(row)"
                            :to="sheetOf(row)!"
                            class="name-link text-[1.0625rem] hover:underline"
                          >
                            {{ row.name }}
                          </RouterLink>
                          <button
                            v-else
                            type="button"
                            class="name-link text-left text-[1.0625rem] hover:underline"
                            @click="peek(row)"
                          >
                            {{ row.name }}
                          </button>
                        </span>
                      </td>
                      <td>
                        <span class="block">{{ classLineOf(row) || t("characters.group.noClass") }}</span>
                        <span class="meta num">{{ levelOf(row) }}</span>
                      </td>
                      <td class="hidden xl:table-cell">
                        {{ row.species?.name ?? "–" }}
                      </td>
                    </template>
                    <td
                      v-else
                      colspan="3"
                      class="text-ink-2"
                    >
                      {{ t("characters.group.noCharacter") }}
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <!-- Mobile: a card per player. -->
          <ul class="flex flex-col gap-4 md:hidden">
            <li
              v-for="player in players"
              :key="player.userId"
              class="card p-4"
            >
              <div class="flex items-center gap-3">
                <Avatar
                  :initials="initialsOf(player.displayName)"
                  :size="44"
                />
                <p class="font-heading font-bold text-heading">
                  {{ player.displayName }}
                  <span
                    v-if="player.own"
                    class="ml-1 text-[0.875rem] font-normal text-ink-2"
                  >{{ t("characters.group.you") }}</span>
                </p>
              </div>
              <ul
                v-if="player.characters.length"
                class="mt-3 divide-y divide-line"
              >
                <li
                  v-for="row in player.characters"
                  :key="row.id"
                  class="flex items-center gap-3 py-2.5"
                >
                  <CharacterPortrait
                    v-if="campaignId"
                    :campaign-id="campaignId"
                    :name="row.name"
                    :cover="portraitOf(row.assetId)"
                    :size="40"
                  />
                  <span class="min-w-0 flex-1">
                    <RouterLink
                      v-if="sheetOf(row)"
                      :to="sheetOf(row)!"
                      class="name-link block text-[1.0625rem]"
                    >
                      {{ row.name }}
                    </RouterLink>
                    <button
                      v-else
                      type="button"
                      class="name-link block text-left text-[1.0625rem]"
                      @click="peek(row)"
                    >
                      {{ row.name }}
                    </button>
                    <span class="meta block">{{ [classLineOf(row), levelOf(row)].filter(Boolean).join(" · ") }}</span>
                  </span>
                </li>
              </ul>
              <p
                v-else
                class="mt-3 text-ink-2"
              >
                {{ t("characters.group.noCharacter") }}
              </p>
            </li>
          </ul>
        </template>
      </div>

      <SectionCard
        :title="t('characters.group.gameMaster')"
        icon="nav-gruppe"
        class="self-start"
      >
        <ul class="flex flex-col gap-3">
          <li
            v-for="member in leaders"
            :key="member.userId"
            class="flex items-center gap-3"
          >
            <Avatar
              :initials="initialsOf(member.displayName)"
              :size="44"
            />
            <span class="min-w-0">
              <span class="block font-heading font-bold text-heading">
                {{ member.displayName }}
                <span
                  v-if="member.userId === me.data.value?.id"
                  class="ml-1 text-[0.875rem] font-normal text-ink-2"
                >{{ t("characters.group.you") }}</span>
              </span>
              <span class="meta block">{{ leaderNote(member) }}</span>
            </span>
          </li>
        </ul>
      </SectionCard>
    </div>
  </SkeletonSwitch>

  <RouterView :key="$route.fullPath" />
</template>

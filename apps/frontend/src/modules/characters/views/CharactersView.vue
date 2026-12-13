<script setup lang="ts">
/**
 * The characters of the campaign. Every member sees all of them: their own (and, for game master
 * and editors, every one) whole, the others as the group's short view (name, player, species,
 * classes). Above the list the group: for game master and editors the numbers and a card per
 * member with their characters ("Charakter zuweisen", "Spieler einladen", also for a prepared
 * character); for players the game master and their fellow players, their own card marked.
 * Search and a player filter narrow the list; a row opens the sheet. "Charakter erstellen" opens
 * the wizard over the list (`…/neu`).
 */
import { toShortId } from "@dnd/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import DataTable, { type TableColumn } from "@/components/data/DataTable.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import ListToolbar from "@/components/page/ListToolbar.vue";
import ResultBar from "@/components/page/ResultBar.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useMe } from "@/core/auth/session";
import { campaignHomePath, useCampaignEdition, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { foldText } from "@/core/search/settledTerm";
import { useToast } from "@/core/ui/toast";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import { settingsQuery } from "@/modules/campaign-settings/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import { archiveCharacter, type CharacterListItem, restoreCharacter } from "../api";
import AssignCharacterDialog from "../components/AssignCharacterDialog.vue";
import CharacterPortrait from "../components/CharacterPortrait.vue";
import GroupProgressDialog from "../components/GroupProgressDialog.vue";
import PlayerCard from "../components/PlayerCard.vue";
import { useCharacterPortraits } from "../portraits";
import GroupRestDialog from "../components/GroupRestDialog.vue";
import { characterMatches, classLineOf, compareCharacters } from "../model";
import { charactersQuery } from "../queries";
import { inviteRouteName, newRouteName, sheetRoute } from "../routes";

const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const edition = useCampaignEdition();
const errorText = useErrorText();
const toast = useToast();
const route = useRoute();
const queryClient = useQueryClient();
const { can } = useCan();
const me = useMe();
const { campaign, campaignId, segment } = useCurrentCampaign();
const format = useFormat();

const area = computed(() => (route.meta.area === "player" ? "player" : "campaign"));
const writable = computed(() => !campaign.value?.readOnly);
/** Game master and editors let the whole group rest. */
const groupResting = ref(false);
/** Game master and editors award experience or release a milestone; `?ep=` (a finished encounter's or quest's reward) opens it prefilled. */
const router = useRouter();
const settings = useCampaignQuery(campaignId, settingsQuery);
const progressionMode = computed(() => settings.data.value?.progression.mode ?? "XP");
const initialExperience = computed(() => {
  const value = Number(route.query.ep);
  return Number.isInteger(value) && value > 0 ? value : null;
});
const advancing = ref(initialExperience.value !== null);
const activeCharacters = computed(() =>
  (characters.data.value ?? []).filter((row) => row.view === "FULL" && row.status !== "ARCHIVED").map((row) => ({ id: row.id, name: row.name })),
);
function stopAdvancing(): void {
  advancing.value = false;
  if (route.query.ep !== undefined) {
    const query = { ...route.query };
    delete query.ep;
    void router.replace({ query });
  }
}
const characterNames = computed(() => Object.fromEntries((characters.data.value ?? []).map((row) => [row.id, row.name])));

const term = ref("");
const active = ref<Record<string, string[]>>({});
const chosen = (key: string) => active.value[key] ?? [];
const archived = computed(() => chosen("status").includes("archived"));
const sort = ref("name");

const characters = useCampaignQuery(campaignId, (id) => charactersQuery(id, archived.value));
const members = useCampaignQuery(campaignId, (id) => membersQuery(id));

const portraitOf = useCharacterPortraits(
  campaignId,
  computed(() => (characters.data.value ?? []).map((row) => row.assetId)),
);

/** Game master, editors (and administrators) manage the group: they assign characters and invite. */
const manages = computed(() => area.value === "campaign" && writable.value);
const canInvite = computed(() => manages.value && can("campaignInvitations.create"));
const activeRows = computed(() => (characters.data.value ?? []).filter((row) => row.view !== "FULL" || row.status !== "ARCHIVED"));
const charactersOf = (userId: string) => activeRows.value.filter((row) => row.playerId === userId).sort(compareCharacters("name"));

/** The cards: for game master and editors every member but the owner; for players the game master first, then the others. */
const cards = computed(() => {
  const all = members.data.value?.data ?? [];
  const owner = all.find((member) => member.isOwner);
  const others = all
    .filter((member) => !member.isOwner)
    .sort((left, right) => left.displayName.localeCompare(right.displayName))
    .map((member) => ({ userId: member.userId, name: member.displayName, note: undefined as string | undefined }));
  if (area.value === "campaign" || !owner) return others;
  return [{ userId: owner.userId, name: owner.displayName, note: t("characters.group.gameMaster") }, ...others];
});
const players = computed(() =>
  (members.data.value?.data ?? [])
    .filter((member) => !member.isOwner && member.role === "PLAYER")
    .map((member) => ({ userId: member.userId, displayName: member.displayName }))
    .sort((left, right) => left.displayName.localeCompare(right.displayName)),
);
const stats = computed(() => {
  const levels = activeRows.value.map((row) => row.level).filter((level) => level > 0);
  const average = levels.length ? Math.round((levels.reduce((sum, level) => sum + level, 0) / levels.length) * 10) / 10 : null;
  return [
    { icon: "ui-users" as const, text: t("characters.stats.players", players.value.length, { count: players.value.length }) },
    { icon: "nav-charaktere" as const, text: t("characters.stats.characters", activeRows.value.length, { count: activeRows.value.length }) },
    ...(average === null ? [] : [{ icon: "ui-star" as const, text: t("characters.stats.level", { level: format.number(average) }) }]),
  ];
});

/** Assigning: from a card (the player chosen) or a character's menu (the character chosen). */
const assigning = ref<{ playerId: string | null; characterId: string | null } | null>(null);
const assignable = computed(() =>
  (characters.data.value ?? []).filter((row): row is FullRow => row.view === "FULL" && row.status !== "ARCHIVED"),
);
const inviteTo = (characterId?: string) => ({
  name: inviteRouteName,
  params: params.value,
  ...(characterId ? { query: { charakter: toShortId(characterId) } } : {}),
});

const playerName = (id: string | null) =>
  id ? (members.data.value?.data.find((member) => member.userId === id)?.displayName ?? t("characters.unknownPlayer")) : t("characters.noPlayer");

const rows = computed(() =>
  (characters.data.value ?? [])
    .filter((row) => characterMatches(row, { needle: foldText(term.value.trim()), players: chosen("player"), playerName }))
    .sort(compareCharacters(sort.value)),
);
const total = computed(() => characters.data.value?.length ?? 0);
const filtered = computed(() => !!term.value.trim() || chosen("player").length > 0);

const filters = computed(() => {
  const players = new Set((characters.data.value ?? []).map((row) => row.playerId ?? "none"));
  return [
    {
      key: "player",
      label: t("characters.filter.player"),
      options: [...players]
        .map((value) => ({ value, label: playerName(value === "none" ? null : value) }))
        .sort((left, right) => left.label.localeCompare(right.label)),
    },
    { key: "status", label: t("characters.filter.status"), options: [{ value: "archived", label: t("characters.filter.archived") }] },
  ];
});
const sortOptions = computed(() => [
  { value: "name", label: t("characters.sort.name") },
  { value: "level", label: t("characters.sort.level") },
  { value: "updated", label: t("characters.sort.updated") },
]);
const columns = computed<TableColumn[]>(() => [
  { key: "name", label: t("characters.columns.name"), width: "32%" },
  { key: "player", label: t("characters.columns.player") },
  { key: "classes", label: t("characters.columns.classes") },
  { key: "species", label: glossary("species", edition.value), class: "hidden xl:table-cell" },
  { key: "level", label: t("characters.columns.level") },
]);

const sheetOf = (row: { id: string }) => sheetRoute(area.value, segment.value ?? "", row.id);
const params = computed(() => ({ campaign: segment.value ?? "" }));
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("characters.title") },
]);
/** A player sees their own characters first. */
const own = (row: CharacterListItem) => !!me.data.value && row.playerId === me.data.value.id;

const failure = ref("");
const busy = ref(false);
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value ?? "", "characters") });
async function run(work: () => Promise<unknown>): Promise<void> {
  failure.value = "";
  busy.value = true;
  try {
    await work();
  } catch (error) {
    failure.value = errorText(error);
  } finally {
    busy.value = false;
    await refresh();
  }
}

const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveCharacter>) => archiveCharacter(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreCharacter>) => restoreCharacter(...args) });

type FullRow = Extract<CharacterListItem, { view: "FULL" }>;
function restore(row: { id: string; name: string }, assetVersion: number, id: string): Promise<void> {
  return run(async () => {
    await restoreMutation.mutateAsync([id, row.id, assetVersion]);
    toast.show(t("characters.toast.restored", { name: row.name }));
  });
}

const archiving = ref<FullRow | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => {
    if (!open && !busy.value) archiving.value = null;
  },
});
async function confirmArchive(): Promise<void> {
  const row = archiving.value;
  const id = campaignId.value;
  if (!row || !id) return;
  await run(async () => {
    const done = await archiveMutation.mutateAsync([id, row.id, row.assetVersion]);
    toast.show(t("characters.toast.archived", { name: row.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(row, done.assetVersion, id) },
    });
  });
  archiving.value = null;
}

function menu(row: CharacterListItem): DropdownItem[] {
  const head: DropdownItem[] = [{ label: t("characters.actions.view"), icon: "aktion-ansehen", to: sheetOf(row) }];
  const id = campaignId.value;
  // The full view is the one who may change the character (its player, game master, editors).
  if (row.view !== "FULL" || !writable.value || !id) return head;
  if (row.status === "ARCHIVED") {
    return [...head, { label: t("characters.actions.restore"), icon: "ui-refresh", action: () => void restore(row, row.assetVersion, id) }];
  }
  const group: DropdownItem[] = manages.value
    ? [
        { label: t("characters.assign.title"), icon: "ui-user", action: () => (assigning.value = { playerId: row.playerId, characterId: row.id }) },
        ...(canInvite.value && !row.playerId ? [{ label: t("characters.actions.inviteFor"), icon: "ui-mail" as const, to: inviteTo(row.id) }] : []),
      ]
    : [];
  return [
    ...head,
    { label: t("characters.actions.build"), icon: "aktion-bearbeiten", to: sheetRoute(area.value, segment.value ?? "", row.id, "build") },
    ...group,
    { divider: true },
    { label: t("characters.actions.archive"), icon: "orig-truhe", danger: true, action: () => (archiving.value = row) },
  ];
}
</script>

<template>
  <ListPageHeader
    :title="t('characters.title')"
    icon="nav-charaktere"
    :subtitle="t('characters.subtitle')"
    :breadcrumb="breadcrumb"
    :create-label="writable && can('characters.create') ? t('characters.create') : undefined"
    :create-to="{ name: newRouteName(area), params, query: route.query }"
  >
    <template
      v-if="writable && can('characters.groupRest') && !archived"
      #extra-actions
    >
      <BaseButton
        v-if="writable && can('characters.award') && !archived"
        icon="ui-star"
        @click="advancing = true"
      >
        {{ progressionMode === "XP" ? t("characters.groupProgress.awardTitle") : t("characters.groupProgress.milestoneTitle") }}
      </BaseButton>
      <BaseButton
        v-if="writable && can('characters.groupRest') && !archived"
        icon="ui-heart"
        @click="groupResting = true"
      >
        {{ t("characters.state.groupRest") }}
      </BaseButton>
    </template>
  </ListPageHeader>
  <GroupProgressDialog
    v-if="advancing && campaignId && characters.data.value && settings.data.value && can('characters.award')"
    :campaign-id="campaignId"
    :mode="progressionMode"
    :characters="activeCharacters"
    :initial-amount="initialExperience"
    @close="stopAdvancing"
  />
  <GroupRestDialog
    v-if="groupResting && campaignId"
    :campaign-id="campaignId"
    :names="characterNames"
    @close="groupResting = false"
  />

  <AssignCharacterDialog
    v-if="assigning && campaignId"
    :campaign-id="campaignId"
    :characters="assignable"
    :players="players"
    :player-id="assigning.playerId"
    :character-id="assigning.characterId"
    @close="assigning = null"
  />

  <CampaignReadOnlyNote class="mb-4" />

  <template v-if="!archived && members.data.value && characters.data.value">
    <ul
      v-if="area === 'campaign'"
      class="mb-5 flex flex-wrap gap-x-6 gap-y-2"
    >
      <li
        v-for="stat in stats"
        :key="stat.icon"
        class="flex items-center gap-2"
      >
        <Icon
          :name="stat.icon"
          :size="22"
          class="text-gold"
        />
        <span class="text-[1rem]">{{ stat.text }}</span>
      </li>
    </ul>
    <SectionCard
      v-if="cards.length || canInvite"
      :title="area === 'campaign' ? t('characters.group.players') : t('characters.group.title')"
      icon="ui-users"
      class="mb-5"
    >
      <template
        v-if="canInvite"
        #header-actions
      >
        <BaseButton
          icon="ui-mail"
          :to="inviteTo()"
        >
          {{ t("characters.group.invite") }}
        </BaseButton>
      </template>
      <p
        v-if="!cards.length"
        class="text-ink-2"
      >
        {{ t("characters.group.empty") }}
      </p>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        <PlayerCard
          v-for="card in cards"
          :key="card.userId"
          :campaign-id="campaignId ?? ''"
          :name="card.name"
          :note="card.note"
          :characters="charactersOf(card.userId)"
          :cover-of="portraitOf"
          :sheet-of="sheetOf"
          :own="area === 'player' && card.userId === me.data.value?.id"
          :can-assign="manages && players.some((player) => player.userId === card.userId)"
          @assign="assigning = { playerId: card.userId, characterId: null }"
        />
      </div>
    </SectionCard>
  </template>

  <ListToolbar
    v-model:query="term"
    v-model:active="active"
    v-model:sort="sort"
    :placeholder="t('characters.search.placeholder')"
    :filters="filters"
    :sort-options="sortOptions"
  />

  <InfoNote
    v-if="failure"
    tone="danger"
    class="mb-4"
    announce
  >
    {{ failure }}
  </InfoNote>

  <InfoNote
    v-if="characters.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(characters.error.value)) }}
  </InfoNote>
  <template v-else>
    <ResultBar
      v-if="!characters.isPending.value && total > 0"
      v-model:sort="sort"
      :sort-options="sortOptions"
      :text="filtered ? t('characters.shown', { count: rows.length, total }) : t('characters.count', total, { count: total })"
    />
    <DataTable
      :columns="columns"
      :rows="rows"
      :row-to="sheetOf"
      :caption="t('characters.caption')"
      :loading="characters.isPending.value"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-center gap-3">
          <CharacterPortrait
            :campaign-id="campaignId ?? ''"
            :name="row.name"
            :cover="portraitOf(row.assetId)"
          />
          <div class="min-w-0">
            <RouterLink
              :to="sheetOf(row)"
              class="name-link text-[1.0625rem] hover:underline"
            >
              {{ row.name }}
            </RouterLink>
            <span
              v-if="own(row)"
              class="ml-2 text-[0.8125rem] text-ink-2"
            >{{ t("characters.yours") }}</span>
            <StatusBadge
              v-if="row.view === 'FULL' && row.status !== 'ACTIVE'"
              :status="row.status"
              class="ml-2"
            />
            <p
              v-if="row.summary"
              class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
            >
              {{ row.summary }}
            </p>
            <p
              v-if="row.species"
              class="meta mt-0.5 xl:hidden"
            >
              {{ row.species.name }}
            </p>
          </div>
        </div>
      </template>
      <template #cell-player="{ row }">
        <span :class="!row.playerId && 'text-ink-3'">{{ playerName(row.playerId) }}</span>
      </template>
      <template #cell-classes="{ row }">
        <span v-if="classLineOf(row)">{{ classLineOf(row) }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-species="{ row }">
        <span v-if="row.species">{{ row.species.name }}</span>
        <span
          v-else
          class="text-ink-3"
        >–</span>
      </template>
      <template #cell-level="{ row }">
        {{ row.level || "–" }}
      </template>
      <template #actions="{ row }">
        <DropdownMenu
          :items="menu(row)"
          :label="t('characters.actions.menu', { name: row.name })"
        />
      </template>
      <template #empty>
        <EmptyState
          v-if="filtered"
          compact
          icon="aktion-suchen"
          :text="t('characters.emptyFilter')"
        />
        <EmptyState
          v-else
          icon="nav-charaktere"
          :text="archived ? t('characters.emptyArchived') : t('characters.empty')"
        >
          <template
            v-if="writable && !archived && can('characters.create')"
            #action
          >
            <BaseButton
              icon="aktion-hinzufuegen"
              :to="{ name: newRouteName(area), params, query: route.query }"
            >
              {{ t("characters.create") }}
            </BaseButton>
          </template>
        </EmptyState>
      </template>
    </DataTable>
  </template>

  <ModalDialog
    v-model="archiveOpen"
    :title="t('characters.archive.title')"
    :busy="busy"
  >
    <p>{{ t("characters.archive.text", { name: archiving?.name ?? "" }) }}</p>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="archiving = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="orig-truhe"
        :loading="busy"
        @click="confirmArchive"
      >
        {{ t("characters.archive.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <RouterView :key="$route.fullPath" />
</template>

<script setup lang="ts">
/**
 * Abenteuer › Musik & Sounds (game master and editors, `/k/<campaign>/abenteuer/musik`): the player
 * on top, then tabs with own addresses: Playlists (list beside the tracks of the chosen one, each
 * track playable), Ambience (layers switched on and mixed while they run) and Effekte (played once
 * per tap). Everything plays on this device only, also when the page is left. Those who may write
 * create playlists and sounds (the tab's primary action), edit and archive them (with undo) through
 * their menus, and restore archived ones below the tab's list; editors open as child routes.
 */
import { toRefSegment } from "@dnd/contracts";
import { useMutation } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import RangeField from "@/components/base/RangeField.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import ListPageHeader from "@/components/page/ListPageHeader.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import FileScanBadge from "@/modules/media/components/FileScanBadge.vue";

import { archivePlaylist, archiveSound, type Playlist, restorePlaylist, restoreSound, type Sound } from "../api";
import PlayerControls from "../components/PlayerControls.vue";
import PlayerDialog from "../components/PlayerDialog.vue";
import { isPlayable, MOOD_TONES, soundPlayable } from "../model";
import { clockOf } from "../player/mixer";
import { useAudioPlayer } from "../player/store";
import { playlistsQuery, soundsQuery } from "../queries";

const props = defineProps<{ tab: "playlists" | "ambience" | "effects" }>();
// i18n-dynamic: audio.moods.*

const { t } = useAppI18n();
const { campaign, campaignId, segment } = useCurrentCampaign();
const { can } = useCan();
const toast = useToast();
const player = useAudioPlayer();
const mixer = ref(false);
const writable = computed(() => !campaign.value?.readOnly);

const playlists = useCampaignQuery(campaignId, (id) => playlistsQuery(id));
const sounds = useCampaignQuery(campaignId, (id) => soundsQuery(id));
const ambience = computed(() => (sounds.data.value ?? []).filter((sound) => sound.kind === "AMBIENCE"));
const effects = computed(() => (sounds.data.value ?? []).filter((sound) => sound.kind === "EFFECT"));

const at = (name: string) => ({ name, params: { campaign: segment.value ?? "" } });
const tabs = computed<TabItem[]>(() => [
  { id: "playlists", label: t("audio.tabs.playlists"), icon: "ui-music", to: at("campaign-audio") },
  { id: "ambience", label: t("audio.tabs.ambience"), icon: "ui-volume", to: at("campaign-audio-ambience") },
  { id: "effects", label: t("audio.tabs.effects"), icon: "ui-sparkle", to: at("campaign-audio-effects") },
]);

const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("common.nav.adventure") },
  { label: t("audio.title") },
]);

/** The chosen playlist: picked here, else the one playing, else the first. */
const picked = ref<string | null>(null);
const shown = computed<Playlist | null>(() => {
  const all = playlists.data.value ?? [];
  return all.find((entry) => entry.id === picked.value) ?? all.find((entry) => entry.id === player.now?.playlistId) ?? all[0] ?? null;
});
const isCurrent = (playlist: Playlist, index: number) => player.now?.playlistId === playlist.id && player.index === index;

function playTrack(playlist: Playlist, index: number): void {
  if (!campaignId.value) return;
  if (isCurrent(playlist, index)) void player.toggle();
  else if (player.now?.playlistId === playlist.id) void player.playTrack(index);
  else void player.playPlaylist(campaignId.value, playlist, index);
}

const minutesOf = (seconds: number) => Math.max(1, Math.round(seconds / 60));
const layerOf = (sound: Sound) => player.layers.find((layer) => layer.soundId === sound.id);
const toggleLayer = (sound: Sound) => (campaignId.value ? void player.toggleLayer(campaignId.value, sound) : undefined);
const playEffect = (sound: Sound) => (campaignId.value ? void player.playEffect(campaignId.value, sound) : undefined);
function soundNote(sound: Sound): string | null {
  if (!sound.file) return t("audio.sounds.noFile");
  if (sound.file.status === "PENDING") return t("media.scan.pending");
  if (sound.file.status === "QUARANTINED") return t("media.scan.blocked");
  return null;
}
const loadError = computed(() => playlists.error.value ?? sounds.error.value);

/** The tab's primary action: a new playlist, ambience or effect in the editor below the tab. */
const create = computed(() => {
  if (!writable.value || !can("audio.create")) return null;
  const name = { playlists: "campaign-audio-playlist-new", ambience: "campaign-audio-ambience-new", effects: "campaign-audio-effects-new" }[props.tab];
  const label = { playlists: t("audio.create.playlist"), ambience: t("audio.create.ambience"), effects: t("audio.create.effect") }[props.tab];
  return { label, to: at(name) };
});
const editRoute = (kind: "playlist" | Sound["kind"], id: string) => ({
  name: kind === "playlist" ? "campaign-audio-playlist-edit" : kind === "EFFECT" ? "campaign-audio-effects-edit" : "campaign-audio-ambience-edit",
  params: { campaign: segment.value ?? "", [kind === "playlist" ? "playlist" : "sound"]: toRefSegment(id) },
});

// Archiving (with undo) and restoring.
const busy = ref(false);
const archived = ref(false);
const archivedPlaylists = useCampaignQuery(
  campaignId,
  (id) => playlistsQuery(id, true),
  () => archived.value && props.tab === "playlists",
);
const archivedSounds = useCampaignQuery(
  campaignId,
  (id) => soundsQuery(id, true),
  () => archived.value && props.tab !== "playlists",
);
const archivedShown = computed(() =>
  props.tab === "playlists"
    ? (archivedPlaylists.data.value ?? []).map((entry) => ({ id: entry.id, name: entry.name, assetVersion: entry.assetVersion, kind: "playlist" as const }))
    : (archivedSounds.data.value ?? [])
      .filter((entry) => entry.kind === (props.tab === "effects" ? "EFFECT" : "AMBIENCE"))
      .map((entry) => ({ id: entry.id, name: entry.name, assetVersion: entry.assetVersion, kind: entry.kind })),
);
const archivedLoading = computed(() => (props.tab === "playlists" ? archivedPlaylists.isPending.value : archivedSounds.isPending.value));

type Entry = { id: string; name: string; assetVersion: number; kind: "playlist" | Sound["kind"] };
const archiveMutation = useMutation({
  mutationFn: async ({ entry, id }: { entry: Entry; id: string }): Promise<{ assetVersion: number }> =>
    entry.kind === "playlist" ? archivePlaylist(id, entry.id, entry.assetVersion) : archiveSound(id, entry.id, entry.assetVersion),
});
const restoreMutation = useMutation({
  mutationFn: async ({ entry, id, assetVersion }: { entry: Entry; id: string; assetVersion: number }): Promise<unknown> =>
    entry.kind === "playlist" ? restorePlaylist(id, entry.id, assetVersion) : restoreSound(id, entry.id, assetVersion),
});

async function run(work: () => Promise<void>): Promise<void> {
  busy.value = true;
  try {
    await work();
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
  } finally {
    busy.value = false;
  }
}

function restore(entry: Entry, assetVersion: number): Promise<void> {
  const id = campaignId.value;
  if (!id) return Promise.resolve();
  return run(async () => {
    await restoreMutation.mutateAsync({ entry, id, assetVersion });
    toast.show(t("audio.toast.restored", { name: entry.name }));
  });
}

function archive(entry: Entry): Promise<void> {
  const id = campaignId.value;
  if (!id) return Promise.resolve();
  return run(async () => {
    const done = await archiveMutation.mutateAsync({ entry, id });
    toast.show(t("audio.toast.archived", { name: entry.name }), {
      action: { label: t("common.actions.undo"), run: () => restore(entry, done.assetVersion) },
    });
  });
}

function menu(entry: Entry): DropdownItem[] {
  if (!writable.value) return [];
  return [
    ...(can("audio.update") ? [{ label: t("audio.actions.edit"), icon: "aktion-bearbeiten" as const, to: editRoute(entry.kind, entry.id) }] : []),
    ...(can("audio.delete")
      ? [{ divider: true } as const, { label: t("audio.actions.archive"), icon: "orig-truhe" as const, danger: true, action: () => void archive(entry) }]
      : []),
  ];
}
const entryOf = (item: Playlist | Sound): Entry => ({
  id: item.id,
  name: item.name,
  assetVersion: item.assetVersion,
  kind: "kind" in item ? item.kind : "playlist",
});
</script>

<template>
  <ListPageHeader
    :title="t('audio.title')"
    icon="nav-musik-sounds"
    :subtitle="t('audio.subtitle')"
    :mobile-subtitle="t('audio.mobileSubtitle')"
    :breadcrumb="breadcrumb"
    :create-label="create?.label"
    :create-to="create?.to"
  />
  <CampaignReadOnlyNote class="mb-4" />

  <section
    class="card mb-5 flex flex-col gap-4 p-4 md:flex-row md:items-start md:gap-6"
    :aria-label="t('audio.player.title')"
  >
    <PlayerControls class="min-w-0 flex-1" />
    <BaseButton
      variant="secondary"
      icon="ui-volume"
      class="self-start"
      @click="mixer = true"
    >
      {{ t("audio.mixer.open") }}
    </BaseButton>
  </section>
  <PlayerDialog v-model="mixer" />

  <TabNav
    :tabs="tabs"
    :label="t('audio.tabs.label')"
    class="mb-4"
  />

  <InfoNote
    v-if="loadError"
    tone="danger"
  >
    {{ t(errorMessageKey(loadError)) }}
  </InfoNote>

  <!-- Playlists -->
  <SkeletonSwitch
    v-else-if="props.tab === 'playlists'"
    :loading="playlists.isPending.value"
  >
    <template #skeleton>
      <div class="grid gap-5 md:grid-cols-[minmax(16rem,21rem)_1fr]">
        <Skeleton
          shape="block"
          class="h-48"
        />
        <Skeleton
          shape="block"
          class="h-64"
        />
      </div>
    </template>
    <EmptyState
      v-if="!shown"
      icon="ui-music"
      :text="t('audio.playlists.empty')"
    >
      <template
        v-if="create"
        #action
      >
        <BaseButton
          variant="primary"
          icon="aktion-hinzufuegen"
          :to="create.to"
        >
          {{ create.label }}
        </BaseButton>
      </template>
    </EmptyState>
    <div
      v-else
      class="grid gap-5 md:grid-cols-[minmax(16rem,21rem)_1fr]"
    >
      <ul
        class="flex gap-3 overflow-x-auto pb-1 md:flex-col md:overflow-visible"
        :aria-label="t('audio.tabs.playlists')"
      >
        <li
          v-for="playlist in playlists.data.value"
          :key="playlist.id"
          class="w-64 shrink-0 md:w-auto"
        >
          <button
            type="button"
            class="card flex w-full items-center gap-3 p-3 text-left transition-colors"
            :class="playlist.id === shown.id ? '!border-primary bg-primary-soft/50' : 'hover:bg-parchment-sunk'"
            :aria-pressed="playlist.id === shown.id"
            @click="picked = playlist.id"
          >
            <span
              class="flex size-12 shrink-0 items-center justify-center rounded-control bg-parchment-sunk text-brand"
              aria-hidden="true"
            >
              <Icon
                :name="player.now?.playlistId === playlist.id && player.playing ? 'ui-volume' : 'ui-music'"
                :size="24"
              />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold text-ink">{{ playlist.name }}</span>
              <span class="meta block">{{ t("audio.playlists.summary", { tracks: playlist.tracks.length, minutes: minutesOf(playlist.totalSeconds) }) }}</span>
              <Badge
                :tone="MOOD_TONES[playlist.mood]"
                class="mt-1"
              >{{ t(`audio.moods.${playlist.mood}`) }}</Badge>
            </span>
          </button>
        </li>
      </ul>

      <section
        class="card min-w-0 p-4 md:p-5"
        :aria-label="t('audio.playlists.tracksOf', { name: shown.name })"
      >
        <div class="mb-3 flex flex-wrap items-start gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="section-title">
              {{ shown.name }}
            </h2>
            <p
              v-if="shown.summary"
              class="meta mt-0.5"
            >
              {{ shown.summary }}
            </p>
          </div>
          <BaseButton
            v-if="shown.tracks.some(isPlayable)"
            icon="ui-play"
            @click="playTrack(shown, 0)"
          >
            {{ t("audio.playlists.playAll") }}
          </BaseButton>
          <DropdownMenu
            v-if="menu(entryOf(shown)).length"
            :items="menu(entryOf(shown))"
            :label="t('audio.actions.menu', { name: shown.name })"
          />
        </div>
        <p
          v-if="shown.tracks.length === 0"
          class="meta"
        >
          {{ t("audio.playlists.noTracks") }}
        </p>
        <ol
          v-else
          class="divide-y divide-line border-y border-line"
        >
          <li
            v-for="(track, index) in shown.tracks"
            :key="track.assignmentId"
            class="flex items-center gap-3 py-2"
            :class="isCurrent(shown, index) && 'bg-parchment-sunk/70'"
          >
            <IconButton
              :icon="isCurrent(shown, index) && player.playing ? 'ui-pause' : 'ui-play'"
              :label="isCurrent(shown, index) && player.playing ? t('audio.player.pauseTrack', { title: track.title ?? track.fileName }) : t('audio.player.playTrack', { title: track.title ?? track.fileName })"
              :disabled="!isPlayable(track)"
              @click="playTrack(shown, index)"
            />
            <span class="num w-5 text-[0.875rem] text-ink-3">{{ index + 1 }}</span>
            <span class="min-w-0 flex-1">
              <span
                class="block truncate"
                :class="isCurrent(shown, index) && 'font-semibold text-brand'"
              >{{ track.title ?? track.fileName }}</span>
              <span
                v-if="track.artist"
                class="meta block truncate"
              >{{ track.artist }}</span>
            </span>
            <FileScanBadge
              :status="track.status"
              class="shrink-0"
            />
            <span class="num text-[0.875rem] text-ink-2">{{ track.durationSeconds === null ? "–" : clockOf(track.durationSeconds) }}</span>
          </li>
        </ol>
      </section>
    </div>
  </SkeletonSwitch>

  <!-- Ambience -->
  <SkeletonSwitch
    v-else-if="props.tab === 'ambience'"
    :loading="sounds.isPending.value"
  >
    <template #skeleton>
      <div class="grid gap-3 md:grid-cols-2">
        <Skeleton
          v-for="n in 4"
          :key="n"
          shape="block"
          class="h-28"
        />
      </div>
    </template>
    <EmptyState
      v-if="ambience.length === 0"
      icon="ui-volume"
      :text="t('audio.ambience.empty')"
    >
      <template
        v-if="create"
        #action
      >
        <BaseButton
          variant="primary"
          icon="aktion-hinzufuegen"
          :to="create.to"
        >
          {{ create.label }}
        </BaseButton>
      </template>
    </EmptyState>
    <template v-else>
      <p class="mb-4 text-ink-2">
        {{ t("audio.ambience.intro") }}
      </p>
      <ul class="grid gap-3 md:grid-cols-2">
        <li
          v-for="sound in ambience"
          :key="sound.id"
          class="card flex flex-col gap-2 p-4"
        >
          <div class="flex items-start gap-2">
            <ToggleSwitch
              class="min-w-0 flex-1"
              :model-value="!!layerOf(sound)"
              :label="sound.name"
              :description="soundNote(sound) ?? sound.summary ?? undefined"
              :disabled="!soundPlayable(sound)"
              @update:model-value="toggleLayer(sound)"
            />
            <DropdownMenu
              v-if="menu(entryOf(sound)).length"
              :items="menu(entryOf(sound))"
              :label="t('audio.actions.menu', { name: sound.name })"
            />
          </div>
          <RangeField
            v-if="layerOf(sound)"
            :model-value="layerOf(sound)!.volume"
            :label="t('audio.ambience.volume', { name: sound.name })"
            hide-label
            @update:model-value="player.setLayerVolume(sound.id, $event)"
          />
        </li>
      </ul>
    </template>
  </SkeletonSwitch>

  <!-- Effects -->
  <SkeletonSwitch
    v-else
    :loading="sounds.isPending.value"
  >
    <template #skeleton>
      <div class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        <Skeleton
          v-for="n in 6"
          :key="n"
          shape="block"
          class="h-20"
        />
      </div>
    </template>
    <EmptyState
      v-if="effects.length === 0"
      icon="ui-sparkle"
      :text="t('audio.effects.empty')"
    >
      <template
        v-if="create"
        #action
      >
        <BaseButton
          variant="primary"
          icon="aktion-hinzufuegen"
          :to="create.to"
        >
          {{ create.label }}
        </BaseButton>
      </template>
    </EmptyState>
    <template v-else>
      <p class="mb-4 text-ink-2">
        {{ t("audio.effects.intro") }}
      </p>
      <ul class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        <li
          v-for="sound in effects"
          :key="sound.id"
          class="card flex items-start"
        >
          <button
            type="button"
            class="flex min-h-20 min-w-0 flex-1 items-center gap-3 rounded-card p-3 text-left hover:bg-parchment-sunk disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
            :disabled="!soundPlayable(sound)"
            :aria-label="t('audio.effects.play', { name: sound.name })"
            @click="playEffect(sound)"
          >
            <span
              class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand"
              aria-hidden="true"
            >
              <Icon
                name="ui-play"
                :size="20"
              />
            </span>
            <span class="min-w-0">
              <span class="block leading-tight font-semibold">{{ sound.name }}</span>
              <span class="meta num">{{ soundNote(sound) ?? clockOf(sound.file?.durationSeconds) }}</span>
            </span>
          </button>
          <DropdownMenu
            v-if="menu(entryOf(sound)).length"
            class="m-1"
            :items="menu(entryOf(sound))"
            :label="t('audio.actions.menu', { name: sound.name })"
          />
        </li>
      </ul>
    </template>
  </SkeletonSwitch>

  <!-- Archived ones of the tab, to restore -->
  <section
    v-if="!loadError && can('audio.restore')"
    class="mt-8"
  >
    <BaseButton
      variant="ghost"
      :icon="archived ? 'ui-chevron-up' : 'ui-chevron-down'"
      :aria-expanded="archived"
      @click="archived = !archived"
    >
      {{ archived ? t("audio.archived.hide") : t("audio.archived.show") }}
    </BaseButton>
    <SkeletonSwitch
      v-if="archived"
      :loading="archivedLoading"
    >
      <template #skeleton>
        <Skeleton
          shape="block"
          class="mt-3 h-12"
        />
      </template>
      <p
        v-if="archivedShown.length === 0"
        class="meta mt-3"
      >
        {{ t("audio.archived.empty") }}
      </p>
      <ul
        v-else
        class="mt-3 divide-y divide-line border-y border-line"
      >
        <li
          v-for="entry in archivedShown"
          :key="entry.id"
          class="flex items-center gap-3 py-2"
        >
          <span class="min-w-0 flex-1 truncate text-ink-2">{{ entry.name }}</span>
          <BaseButton
            v-if="writable"
            size="sm"
            icon="ui-refresh"
            :disabled="busy"
            @click="restore(entry, entry.assetVersion)"
          >
            {{ t("audio.actions.restore") }}
          </BaseButton>
        </li>
      </ul>
    </SkeletonSwitch>
  </section>

  <RouterView :key="$route.fullPath" />
</template>

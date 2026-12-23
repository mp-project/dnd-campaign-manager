<script setup lang="ts">
/**
 * The players' board (`/k/<campaign>/spiel/spielbrett`) while a session runs: in the middle what the
 * game master shows, the latest discoveries as cards at the edges (below it on narrow screens, to
 * swipe), the own character in the bar at the bottom. Without a running session the next one.
 * As a presentation (`meta.presentation`, a second screen) without the character bar; a picture shown
 * by itself fills the whole screen there.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useViewAs } from "@/core/campaign/viewAs";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import CharacterDock from "@/modules/characters/components/CharacterDock.vue";
import { DISCOVERY_KINDS, useDiscoveries } from "@/modules/content-shares/discoveries";
import { assetCoversQuery, campaignPictureQuery } from "@/modules/media/queries";
import NextSession from "@/modules/sessions/components/NextSession.vue";

import { useSessionClock } from "../actions";
import BoardCard from "../components/board/BoardCard.vue";
import BoardStage from "../components/board/BoardStage.vue";
import QuickNoteDialog from "../components/QuickNoteDialog.vue";
import { clockText } from "../model";
import { gameBoardQuery } from "../queries";

const CARDS = 6;
const TILTS = [-3, 2.5, 3, -2.5, -2, 3] as const;

// i18n-dynamic: content-shares.discoveries.kind.*
const { t } = useAppI18n();
const { can } = useCan();
const route = useRoute();
const presentation = computed(() => !!route.meta.presentation);
const opener = useContentOpener();
const { campaign, campaignId } = useCurrentCampaign();
const viewAs = useViewAs(campaignId);

const query = useCampaignQuery(campaignId, gameBoardQuery);
const session = computed(() => query.data.value?.session ?? null);
const shown = computed(() => query.data.value?.shown ?? null);
/** A picture shown by itself fills the whole presentation. */
const fullPicture = computed(() => (shown.value?.kind === "PICTURE" ? shown.value.picture : null));
const shownAssetId = computed(() => (shown.value?.kind === "CONTENT" ? shown.value.asset.id : null));
const elapsed = useSessionClock(() => session.value);
const picture = useCampaignQuery(campaignId, campaignPictureQuery, () => !!session.value);

const { discoveries } = useDiscoveries(() => campaignId.value ?? "");
const latest = computed(() => discoveries.value.slice(0, CARDS));
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(campaignId.value ?? "", latest.value.map((entry) => entry.asset.id)),
    enabled: !!campaignId.value && latest.value.length > 0,
  })),
);
const cards = computed(() =>
  latest.value.map(({ id, asset }, index) => {
    const kind = opener.kindOf(asset);
    const known = DISCOVERY_KINDS.find((entry) => entry.assetType === asset.assetType);
    return {
      id,
      asset,
      tilt: TILTS[index % TILTS.length]!,
      icon: kind?.icon ?? ("nav-entdeckungen" as const),
      kind: known ? t(`content-shares.discoveries.kind.${known.assetType}`) : kind ? t(kind.label) : "",
      cover: covers.data.value?.get(asset.id) ?? null,
    };
  }),
);
/** The cards at the left and right edge, taken in turns so the newest lie on top of both. */
const edges = computed(() => [cards.value.filter((_, index) => index % 2 === 0), cards.value.filter((_, index) => index % 2 === 1)] as const);

const noting = ref(false);
const canNote = computed(() => can("notes.create") && !campaign.value?.readOnly && !viewAs.player.value);
</script>

<template>
  <InfoNote
    v-if="query.isError.value && !query.data.value"
    tone="danger"
  >
    {{ t(errorMessageKey(query.error.value)) }}
  </InfoNote>
  <SkeletonSwitch
    v-else
    :loading="query.isPending.value || !campaignId"
  >
    <template #skeleton>
      <div class="mx-auto grid max-w-200 gap-4">
        <Skeleton shape="heading" />
        <Skeleton
          shape="block"
          height="20rem"
        />
      </div>
    </template>
    <div
      v-if="campaignId && !session"
      class="mx-auto grid max-w-200 gap-5"
    >
      <h1 class="page-title">
        {{ t("game-table.nav.board") }}
      </h1>
      <EmptyState
        icon="nav-spielbrett"
        :title="t('game-table.player.idleTitle')"
        :text="t('game-table.player.idleText')"
      />
      <NextSession :campaign-id="campaignId" />
    </div>
    <div
      v-else-if="campaignId && session && presentation && fullPicture"
      class="fixed inset-0 z-40 flex items-center justify-center bg-navy-950"
    >
      <img
        :src="fullPicture.link.url"
        :alt="fullPicture.altText ?? ''"
        class="size-full object-contain"
        @error="query.refetch()"
      >
    </div>
    <div
      v-else-if="campaignId && session"
      class="grid gap-6"
      :class="cards.length > 0 && 'xl:grid-cols-[10rem_minmax(0,1fr)_10rem] xl:gap-8 2xl:grid-cols-[13rem_minmax(0,1fr)_13rem] 2xl:gap-10'"
    >
      <div
        v-for="(edge, side) in cards.length ? edges : []"
        :key="side"
        class="hidden content-start gap-8 pt-12 xl:grid"
        :class="side === 0 ? 'order-1' : 'order-3'"
      >
        <BoardCard
          v-for="card in edge"
          :key="card.id"
          :campaign-id="campaignId"
          :title="card.asset.title"
          :kind="card.kind"
          :icon="card.icon"
          :cover="card.cover"
          :tilt="card.tilt"
          :active="card.asset.id === shownAssetId"
          @open="opener.open(card.asset)"
        />
      </div>
      <div class="mx-auto grid w-full max-w-220 min-w-0 content-start gap-4 xl:order-2">
        <header class="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div class="min-w-0">
            <p class="eyebrow text-brand">
              {{ session.pausedAt ? t("game-table.run.paused") : t("game-table.run.label") }}
            </p>
            <h1 class="page-title">
              {{ session.name ?? t("game-table.player.session", { number: session.number }) }}
            </h1>
          </div>
          <span
            class="num font-heading text-[1.25rem] font-bold text-ink-2"
            role="timer"
            :aria-label="t('game-table.run.clock')"
          >{{ clockText(elapsed) }}</span>
        </header>
        <BoardStage
          :campaign-id="campaignId"
          :shown="shown"
          :campaign-picture="picture.data.value?.link ?? null"
          @picture-failed="query.refetch()"
        />
        <section
          v-if="cards.length"
          class="min-w-0 xl:hidden"
          aria-labelledby="board-cards"
        >
          <h2
            id="board-cards"
            class="section-title"
          >
            {{ t("game-table.player.discoveries") }}
          </h2>
          <ul class="-mx-1 flex snap-x gap-5 overflow-x-auto px-2 py-4">
            <li
              v-for="card in cards"
              :key="card.id"
              class="w-36 shrink-0 snap-center md:w-44"
            >
              <BoardCard
                :campaign-id="campaignId"
                :title="card.asset.title"
                :kind="card.kind"
                :icon="card.icon"
                :cover="card.cover"
                :tilt="card.tilt / 2"
                :active="card.asset.id === shownAssetId"
                @open="opener.open(card.asset)"
              />
            </li>
          </ul>
        </section>
      </div>
      <CharacterDock
        v-if="!presentation"
        :campaign-id="campaignId"
      >
        <BaseButton
          v-if="canNote"
          variant="outline-gold"
          icon="nav-notizen"
          class="max-lg:gap-0!"
          :aria-label="t('game-table.notes.create')"
          @click="noting = true"
        >
          <span class="max-lg:hidden">{{ t("game-table.player.note") }}</span>
        </BaseButton>
      </CharacterDock>
      <QuickNoteDialog
        v-if="noting"
        :campaign-id="campaignId"
        visibility="PRIVATE"
        @close="noting = false"
      />
    </div>
  </SkeletonSwitch>
</template>

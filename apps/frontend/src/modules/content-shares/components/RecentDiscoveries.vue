<script setup lang="ts">
/**
 * "Neu entdeckt" on the player view's overview: what the game master revealed to the signed-in
 * player, newest first, each with its kind and since when; a name opens the content like a
 * mention would (dialog or its page). Game master and editors looking at the player view get
 * "Zuletzt freigegeben" instead: the campaign's shares, newest first.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { contentSharesQuery, revealedSharesQuery } from "../queries";

const props = defineProps<{ campaignId: string }>();

/** At most this many; the discoveries page lists the rest. */
const SHOWN = 6;

const { t } = useAppI18n();
const { relative } = useFormat();
const opener = useContentOpener();
const { role } = useCurrentCampaign();
/** A player learns what reached them; game master and editors see what they revealed. */
const player = computed(() => role.value === "PLAYER");
const revealed = useCampaignQuery(() => props.campaignId, revealedSharesQuery, () => player.value);
const all = useCampaignQuery(() => props.campaignId, contentSharesQuery, () => !player.value);
const shares = computed(() => (player.value ? revealed : all));
const pending = computed(() => shares.value.isPending.value);
const failed = computed(() => (shares.value.isError.value ? shares.value.error.value : null));

const rows = computed(() => {
  const list = player.value
    ? (revealed.data.value ?? []).map((share) => ({ id: share.id, asset: share.asset, at: share.revealedAt }))
    : [...(all.data.value?.values() ?? [])]
        .map((share) => ({ id: share.id, asset: share.asset, at: share.createdAt }))
        .sort((left, right) => right.at.localeCompare(left.at));
  return list.slice(0, SHOWN).map((share) => {
    const asset = { id: share.asset.id, assetType: share.asset.assetType };
    return { id: share.id, asset, title: share.asset.title, kind: opener.kindOf(asset), at: share.at, opens: opener.canOpen(asset) };
  });
});
</script>

<template>
  <SectionCard
    :title="player ? t('content-shares.recent.title') : t('content-shares.recent.titleGameMaster')"
    icon="nav-entdeckungen"
  >
    <SkeletonSwitch
      v-if="pending"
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
      v-else-if="failed"
      tone="danger"
    >
      {{ t(errorMessageKey(failed)) }}
    </InfoNote>
    <p
      v-else-if="!rows.length"
      class="text-ink-2"
    >
      {{ player ? t("content-shares.recent.empty") : t("content-shares.recent.emptyGameMaster") }}
    </p>
    <ul
      v-else
      class="flex flex-col divide-y divide-line"
    >
      <li
        v-for="row in rows"
        :key="row.id"
        class="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
      >
        <Icon
          :name="row.kind?.icon ?? 'nav-entdeckungen'"
          :size="20"
          class="shrink-0 text-gold"
        />
        <span class="min-w-0 flex-1">
          <button
            v-if="row.opens"
            type="button"
            class="name-link block max-w-full truncate text-left"
            @click="opener.open(row.asset)"
          >
            {{ row.title }}
          </button>
          <span
            v-else
            class="block truncate font-semibold text-heading"
          >{{ row.title }}</span>
          <span
            v-if="row.kind"
            class="meta block truncate"
          >{{ t(row.kind.label) }}</span>
        </span>
        <time
          class="meta num shrink-0"
          :datetime="row.at"
        >{{ relative(row.at) }}</time>
      </li>
    </ul>
  </SectionCard>
</template>

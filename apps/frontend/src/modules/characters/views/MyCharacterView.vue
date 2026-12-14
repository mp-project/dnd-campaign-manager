<script setup lang="ts">
/**
 * "Mein Charakter" (`/k/<campaign>/spiel/charakter`): leads on to the sheet of the own character
 * last opened in this browser, else the first by name. Without an own character it says so and
 * offers creating one where the player may (game master and editors in the player view alike).
 */
import { computed, watch } from "vue";
import { useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import { rememberedCharacter, useOwnCharacters } from "../myCharacter";
import { newRouteName, sheetRoute } from "../routes";

const { t } = useAppI18n();
const router = useRouter();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();
const { characters, own } = useOwnCharacters(campaignId);

const target = computed(() => {
  if (!campaignId.value || characters.isPending.value) return null;
  const remembered = rememberedCharacter(campaignId.value);
  return own.value.find((row) => row.id === remembered) ?? own.value[0] ?? null;
});
watch(
  target,
  (row) => {
    if (row) void router.replace(sheetRoute("player", segment.value ?? "", row.id));
  },
  { immediate: true },
);

const canCreate = computed(() => can("characters.create") && !campaign.value?.readOnly);
const breadcrumb = computed(() =>
  campaign.value ? [{ label: campaign.value.name, to: campaignHomePath(campaign.value) }, { label: t("characters.nav.myCharacter") }] : [],
);
</script>

<template>
  <InfoNote
    v-if="characters.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(characters.error.value)) }}
  </InfoNote>
  <SkeletonSwitch
    v-else
    :loading="characters.isPending.value || !!target"
  >
    <template #skeleton>
      <FormSkeleton />
    </template>
    <PageHeader
      :title="t('characters.nav.myCharacter')"
      icon="nav-mein-charakter"
      :breadcrumb="breadcrumb"
    />
    <EmptyState
      icon="nav-mein-charakter"
      :title="t('characters.mine.emptyTitle')"
      :text="t('characters.mine.empty')"
    >
      <template
        v-if="canCreate"
        #action
      >
        <BaseButton
          variant="primary"
          icon="aktion-hinzufuegen"
          :to="{ name: newRouteName('player'), params: { campaign: segment ?? '' } }"
        >
          {{ t("characters.create") }}
        </BaseButton>
      </template>
    </EmptyState>
  </SkeletonSwitch>
</template>

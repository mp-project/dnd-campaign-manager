<script setup lang="ts">
/**
 * The dialog copying library content into a campaign, in both directions (`openLibraryCopy`): from
 * the library the campaign is chosen (those the account leads or edits that take changes), from a
 * campaign's list the library content of that kind. The copy stays linked to the library: changes
 * there are offered as updates (settings › Daten). While the library entry holding the content is
 * built the dialog says so, then the campaign's import drawer opens.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { myCampaignsQuery } from "@/core/campaign/campaign";
import { libraryQuery } from "@/core/campaign/library";
import { useAppI18n } from "@/core/i18n";
import { type SearchAssetType, useSearch } from "@/core/search/useSearch";

import { libraryCopyRequest } from "@/core/campaign/libraryCopyRequest";
import { useLibraryCopy } from "../libraryCopy";

const { t } = useAppI18n();
const libraryCopy = useLibraryCopy();

const request = computed(() => libraryCopyRequest.value);
const open = computed({
  get: () => request.value !== null,
  set: (value) => {
    if (!value && !libraryCopy.copy.isPending) libraryCopyRequest.value = null;
  },
});

const campaigns = useQuery(computed(() => ({ ...myCampaignsQuery, enabled: request.value?.mode === "toCampaign" })));
const targets = computed(() =>
  (campaigns.data.value?.data ?? []).filter(
    (campaign) => (campaign.role === "OWNER" || campaign.role === "EDITOR") && !campaign.readOnly && !campaign.archivedAt,
  ),
);
const target = ref("");
watch(targets, (list) => {
  if (!list.some((campaign) => campaign.id === target.value)) target.value = list.length === 1 ? (list[0]?.id ?? "") : "";
}, { immediate: true });

const library = useQuery(computed(() => ({ ...libraryQuery, enabled: request.value?.mode === "fromLibrary" })));
const term = ref("");
const types = computed<SearchAssetType[] | undefined>(() =>
  request.value?.mode === "fromLibrary" ? [request.value.assetType as SearchAssetType] : undefined,
);
const search = useSearch({ campaignId: () => library.data.value?.id ?? null, term, types, listEmpty: true, limit: 50 });
const chosen = ref<string[]>([]);
const error = ref("");

watch(request, () => {
  term.value = "";
  chosen.value = [];
  error.value = "";
});

function toggle(assetId: string, on: boolean): void {
  chosen.value = on ? [...chosen.value, assetId] : chosen.value.filter((id) => id !== assetId);
}

function submit(): void {
  error.value = "";
  const current = request.value;
  if (!current) return;
  if (current.mode === "toCampaign") {
    const campaign = targets.value.find((candidate) => candidate.id === target.value);
    if (!campaign) {
      error.value = t("marketplace.adopt.targetMissing");
      return;
    }
    libraryCopy.copy.mutate({ campaign, assetIds: current.assetIds }, { onSuccess: () => (libraryCopyRequest.value = null) });
    return;
  }
  if (chosen.value.length === 0) {
    error.value = t("marketplace.libraryCopy.nothingChosen");
    return;
  }
  libraryCopy.copy.mutate({ campaign: current.campaign, assetIds: chosen.value }, { onSuccess: () => (libraryCopyRequest.value = null) });
}

const title = computed(() =>
  request.value?.mode === "toCampaign"
    ? t("marketplace.libraryCopy.toCampaignTitle", { name: request.value.title })
    : t("marketplace.libraryCopy.fromLibraryTitle", { name: request.value?.campaign.name ?? "" }),
);
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="title"
    width="640px"
    :busy="libraryCopy.copy.isPending"
  >
    <div
      v-if="request"
      class="grid gap-4"
    >
      <template v-if="request.mode === 'toCampaign'">
        <p>{{ t("marketplace.libraryCopy.toCampaignText") }}</p>
        <SkeletonSwitch :loading="campaigns.isPending.value">
          <template #skeleton>
            <Skeleton
              shape="block"
              class="h-24"
            />
          </template>
          <FormField
            v-if="targets.length"
            :label="t('marketplace.adopt.target')"
            :error="error"
            required
          >
            <div
              class="grid gap-2 sm:grid-cols-2"
              role="radiogroup"
            >
              <RadioCard
                v-for="campaign in targets"
                :key="campaign.id"
                v-model="target"
                :value="campaign.id"
                name="library-copy-target"
                icon="nav-kampagne"
                :label="campaign.name"
                :description="t(campaign.role === 'OWNER' ? 'marketplace.adopt.asGameMaster' : 'marketplace.adopt.asEditor')"
              />
            </div>
          </FormField>
          <EmptyState
            v-else
            compact
            icon="nav-kampagne"
            :text="t('marketplace.adopt.noTarget')"
          />
        </SkeletonSwitch>
      </template>
      <template v-else>
        <p>{{ t("marketplace.libraryCopy.fromLibraryText") }}</p>
        <TextInput
          v-model="term"
          icon="aktion-suchen"
          :placeholder="t('marketplace.libraryCopy.search')"
          :aria-label="t('marketplace.libraryCopy.search')"
        />
        <FormField
          :label="t('marketplace.libraryCopy.contents')"
          :error="error"
        >
          <SkeletonSwitch :loading="library.isPending.value || (search.pending.value && !search.hits.value.length)">
            <template #skeleton>
              <Skeleton
                :lines="4"
              />
            </template>
            <div
              v-if="search.hits.value.length"
              class="grid max-h-80 gap-1 overflow-y-auto"
            >
              <CheckBox
                v-for="hit in search.hits.value"
                :key="hit.id"
                :model-value="chosen.includes(hit.id)"
                :label="hit.name"
                @update:model-value="toggle(hit.id, $event === true)"
              />
            </div>
            <EmptyState
              v-else
              compact
              icon="nav-bibliothek"
              :text="t('marketplace.libraryCopy.empty')"
            />
          </SkeletonSwitch>
        </FormField>
      </template>
      <InfoNote icon="ui-info">
        {{ t("marketplace.libraryCopy.note") }}
      </InfoNote>
      <InfoNote
        v-if="libraryCopy.preparing"
        icon="ui-refresh"
      >
        {{ t("marketplace.libraryCopy.preparing") }}
      </InfoNote>
    </div>
    <template #footer>
      <BaseButton
        :disabled="libraryCopy.copy.isPending"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-import"
        :loading="libraryCopy.copy.isPending"
        data-track="marketplace.libraryCopy.start"
        @click="submit"
      >
        {{ t("marketplace.libraryCopy.start") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

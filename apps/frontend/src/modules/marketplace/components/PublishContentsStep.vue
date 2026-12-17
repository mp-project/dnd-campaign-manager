<script setup lang="ts">
/**
 * Step „Inhalte“ of publishing: first what goes into the package, chosen content (places, persons,
 * items …) or the whole campaign (fixed for a new version), then the campaign it comes from (those
 * the viewer leads; fixed for a new version), and for a content package the content, ticked off in
 * a list of the campaign's content by kind and name (`PublishContentPicker`); what it names comes
 * along and official content it uses is only described, both shown as the API answers
 * (`POST …/marketplace/selection`).
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignQuery, myCampaignsQuery } from "@/core/campaign/campaign";
import { myLibraryQuery } from "@/core/campaign/library";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { PackageSelection } from "../api";
import PublishContentPicker from "./PublishContentPicker.vue";
import { PACKAGE_KINDS } from "../model";
import { PACKAGE_ASSET_TYPES, type PublishErrors, type PublishForm } from "../publishing";
import { packageSelectionQuery } from "../queries";

const form = defineModel<PublishForm>("form", { required: true });
const props = defineProps<{ errors: PublishErrors; newVersion: boolean; refused: readonly string[] }>();

// i18n-dynamic: marketplace.kinds.*, marketplace.publish.kindHints.*
const { t } = useAppI18n();
const format = useFormat();

const campaigns = useQuery(myCampaignsQuery);
const library = useQuery(myLibraryQuery);
const ownCampaigns = computed(() => (campaigns.data.value?.data ?? []).filter((campaign) => campaign.role === "OWNER"));
// A workbench (official content, opened by an administrator) is in no campaign list: it is offered as it was preset.
const preset = useQuery(
  computed(() => ({
    ...campaignQuery(form.value.campaignId),
    enabled:
      !!form.value.campaignId &&
      !!campaigns.data.value &&
      form.value.campaignId !== library.data.value?.id &&
      !ownCampaigns.value.some((campaign) => campaign.id === form.value.campaignId),
  })),
);
/** The workbench or official campaign the drawer was opened from (administrators): offered as the source. */
const workbench = computed(() => {
  const found = preset.data.value;
  return found && (found.kind === "WORKBENCH" || found.kind === "OFFICIAL" || (found.kind === "LIBRARY" && !found.isOwner)) ? found : null;
});
const campaignOptions = computed(() => [
  { value: "", label: t("marketplace.publish.chooseCampaign") },
  ...(library.data.value && !workbench.value ? [{ value: library.data.value.id, label: t("marketplace.publish.fromLibrary") }] : []),
  ...(workbench.value
    ? [
        {
          value: workbench.value.id,
          label:
            workbench.value.kind === "OFFICIAL"
              ? t("marketplace.publish.officialCampaign", { name: workbench.value.name })
              : workbench.value.kind === "LIBRARY"
                ? t("marketplace.publish.officialLibrary")
                : t("marketplace.publish.workbench", { name: workbench.value.name }),
        },
      ]
    : []),
  ...ownCampaigns.value.map((campaign) => ({ value: campaign.id, label: campaign.name })),
]);

watch(
  () => form.value.campaignId,
  (now, before) => {
    if (before && now !== before) form.value.assetIds = [];
  },
);

function remove(assetId: string): void {
  form.value.assetIds = form.value.assetIds.filter((id) => id !== assetId);
}

const selection = useQuery(computed(() => packageSelectionQuery(form.value.campaignId, form.value.kind === "CONTENT" ? form.value.assetIds : [])));
const lastSelection = ref<PackageSelection | null>(null);
watch(
  () => selection.data.value,
  (answer) => {
    if (answer) lastSelection.value = answer;
  },
  { immediate: true },
);
const shown = computed(() => (form.value.assetIds.length > 0 ? lastSelection.value : null));
const chosen = computed(() => {
  const named = new Map((shown.value?.included ?? []).map((entry) => [entry.assetId, entry]));

  return form.value.assetIds.map((assetId) => ({ assetId, entry: named.get(assetId) ?? null }));
});
const alongside = computed(() => (shown.value?.included ?? []).filter((entry) => !form.value.assetIds.includes(entry.assetId)));
const unavailable = computed(() => new Set([...(shown.value?.refused ?? []), ...props.refused]));
</script>

<template>
  <div class="grid gap-5">
    <FormField
      :label="t('marketplace.publish.kind')"
      :hint="newVersion ? t('marketplace.publish.kindFixed') : undefined"
    >
      <div
        class="grid gap-2 sm:grid-cols-2"
        role="radiogroup"
      >
        <RadioCard
          v-for="option in PACKAGE_KINDS"
          :key="option.kind"
          v-model="form.kind"
          :value="option.kind"
          name="marketplace-publish-kind"
          :icon="option.icon"
          :label="t(`marketplace.kinds.${option.kind}`)"
          :description="t(`marketplace.publish.kindHints.${option.kind}`)"
          :disabled="newVersion"
        />
      </div>
    </FormField>

    <FormField
      v-slot="field"
      name="campaignId"
      :label="form.kind === 'CONTENT' ? t('marketplace.publish.sourceCampaign') : t('marketplace.publish.campaign')"
      :hint="newVersion ? t('marketplace.publish.campaignFixed') : form.kind === 'CONTENT' ? t('marketplace.publish.sourceCampaignHint') : t('marketplace.publish.campaignHint')"
      :error="errors.campaignId"
      required
    >
      <SelectInput
        :id="field.id"
        v-model="form.campaignId"
        :options="campaignOptions"
        :disabled="newVersion"
        :invalid="field.invalid"
        :aria-describedby="field.describedby"
        :aria-required="field.required"
      />
    </FormField>

    <template v-if="form.kind === 'CONTENT' && form.campaignId">
      <FormField
        name="assetIds"
        :label="t('marketplace.publish.content')"
        :hint="t('marketplace.publish.contentHint')"
        :error="errors.assetIds"
        required
      >
        <PublishContentPicker
          v-model="form.assetIds"
          :campaign-id="form.campaignId"
          :types="PACKAGE_ASSET_TYPES"
          :invalid="!!errors.assetIds"
        />
      </FormField>

      <section
        v-if="form.assetIds.length"
        class="grid gap-2"
      >
        <h3 class="section-title">
          {{ t("marketplace.publish.chosen", form.assetIds.length, { count: format.number(form.assetIds.length) }) }}
        </h3>
        <ul class="grid gap-1.5">
          <li
            v-for="item in chosen"
            :key="item.assetId"
            class="card flex items-center gap-3 px-3 py-2"
          >
            <div class="min-w-0 flex-1">
              <SkeletonSwitch
                :loading="!item.entry && !unavailable.has(item.assetId) && selection.isFetching.value"
              >
                <template #skeleton>
                  <Skeleton shape="text" />
                </template>
                <p
                  v-if="unavailable.has(item.assetId)"
                  class="text-danger"
                >
                  {{ t("marketplace.publish.refused") }}
                </p>
                <p v-else>
                  {{ item.entry?.title }}
                </p>
              </SkeletonSwitch>
            </div>
            <IconButton
              icon="aktion-schliessen"
              :label="t('marketplace.publish.removeContent', { name: item.entry?.title ?? '' })"
              @click="remove(item.assetId)"
            />
          </li>
        </ul>
      </section>

      <InfoNote
        v-if="selection.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(selection.error.value)) }}
      </InfoNote>
      <section
        v-if="alongside.length"
        class="grid gap-1"
      >
        <h3 class="section-title">
          {{ t("marketplace.publish.alongside") }}
        </h3>
        <p class="text-[0.9375rem] text-ink-2">
          {{ t("marketplace.publish.alongsideHint") }}
        </p>
        <p>{{ format.list(alongside.map((entry) => entry.title)) }}</p>
      </section>
      <section
        v-if="shown?.official.length"
        class="grid gap-1"
      >
        <h3 class="section-title">
          {{ t("marketplace.publish.official") }}
        </h3>
        <p class="text-[0.9375rem] text-ink-2">
          {{ t("marketplace.publish.officialHint") }}
        </p>
        <p>{{ format.list(shown.official.map((entry) => entry.title)) }}</p>
      </section>
      <InfoNote
        v-if="shown?.droppedLinks"
        icon="ui-info"
      >
        {{ t("marketplace.publish.droppedLinks", shown.droppedLinks) }}
      </InfoNote>
    </template>
    <InfoNote
      v-else-if="form.kind === 'CAMPAIGN'"
      icon="ui-info"
    >
      {{ t("marketplace.publish.campaignNote") }}
    </InfoNote>
  </div>
</template>

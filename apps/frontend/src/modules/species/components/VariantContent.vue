<script setup lang="ts">
/**
 * Short overview of one variant (decision of 06.12.): which species and group it belongs to, for
 * the game master whether it is deactivated or stays with the GM, its short text and description,
 * and the features it grants from their level, each opening over this dialog. Opened as the peek
 * of `SPECIES_VARIANT` references (`defineContentView`), so the species dialog's variant names, mentions
 * and references open it alike. Players only ever get active variants (the catalog's rule).
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentReferences, warningOf } from "@/core/content/references";
import AssetPicture from "@/modules/media/components/AssetPicture.vue";

import { listSpeciesCatalog, type SpeciesVariant } from "../api";
import { useSpeciesFormat } from "../format";
import { useSpeciesI18n } from "../i18n";
import { editableVariantsQuery, speciesQuery, speciesVariantsQuery } from "../queries";
import { variantVisibility } from "../variants";

const props = defineProps<{ campaignId: string; variantAssetId: string }>();

const { t } = useSpeciesI18n();
const format = useSpeciesFormat();
const sectionId = useId();

/** The species the variant belongs to (the catalog's rule decides whether the viewer may see it). */
const owner = useQuery(
  computed(() => ({
    queryKey: campaignKey(props.campaignId, "species", "of-variant", props.variantAssetId),
    queryFn: async () => (await listSpeciesCatalog(props.campaignId, { variantAssetId: props.variantAssetId, limit: 1 })).data[0] ?? null,
    ...cachePolicy("content"),
  })),
);
const speciesId = computed(() => owner.data.value?.id ?? null);
const species = useCampaignQuery(
  () => props.campaignId,
  (id) => speciesQuery(id, speciesId.value ?? ""),
  () => !!speciesId.value,
);
const readable = useCampaignQuery(
  () => props.campaignId,
  (id) => speciesVariantsQuery(id, speciesId.value ?? ""),
  () => !!speciesId.value,
);
/** Deactivated variants only show in the campaign's own list, which the game master reads. */
const own = computed(() => species.data.value?.view === "FULL");
const editable = useCampaignQuery(
  () => props.campaignId,
  (id) => editableVariantsQuery(id, speciesId.value ?? ""),
  () => !!speciesId.value && own.value,
);
const variant = computed<SpeciesVariant | null>(
  () =>
    [...(readable.data.value ?? []), ...(own.value ? (editable.data.value ?? []) : [])].find(
      (entry) => entry.assetId === props.variantAssetId,
    ) ?? null,
);
const group = computed(() => species.data.value?.variantGroups.find((entry) => entry.code === variant.value?.variantGroupCode));
const grants = computed(() => [...(variant.value?.featureGrants ?? [])].sort((a, b) => a.displayOrder - b.displayOrder));
const references = useContentReferences(
  () => props.campaignId,
  computed(() =>
    grants.value.flatMap((grant) => [grant.featureAssetId, ...(grant.targetFeatureAssetId ? [grant.targetFeatureAssetId] : [])]),
  ),
);
const warning = (assetId: string) => (variant.value?.view === "FULL" ? warningOf(references.get(assetId)) : null);
const loading = computed(
  () => owner.isPending.value || (!!speciesId.value && (species.isPending.value || readable.isPending.value || (own.value && editable.isPending.value))),
);

// i18n-dynamic: species.grantOperations.*
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch
      :loading="loading"
    >
      <template #skeleton>
        <div class="grid gap-3">
          <Skeleton shape="chip" />
          <Skeleton
            shape="text"
            :lines="4"
          />
        </div>
      </template>
      <div
        v-if="variant && species.data.value"
        class="grid gap-5"
      >
        <AssetPicture
          :campaign-id="campaignId"
          :asset-id="variant.assetId"
          large
        />
        <p class="meta">
          {{ t("species.variants.of", { species: species.data.value.name, group: group?.name ?? variant.variantGroupCode }) }}
        </p>
        <div
          v-if="variant.view === 'FULL'"
          class="flex flex-wrap items-center gap-2"
        >
          <Badge
            v-if="variant.status === 'ARCHIVED'"
            tone="sand"
          >
            {{ t("species.variants.deactivated") }}
          </Badge>
          <VisibilityLabel
            :value="variantVisibility(species.data.value, variant)"
            short
            :size="16"
            class="text-[0.8125rem] text-ink-2"
          />
        </div>
        <p
          v-if="variant.summary"
          class="font-heading text-[1.0625rem] leading-snug text-heading italic"
        >
          {{ variant.summary }}
        </p>
        <SafeHtml
          v-if="variant.descriptionHtml"
          :html="variant.descriptionHtml"
        />
        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-features`"
        >
          <h3
            :id="`${sectionId}-features`"
            class="dialog-heading"
          >
            {{ t("species.variants.features") }}
          </h3>
          <p
            v-if="!grants.length"
            class="text-ink-2"
          >
            {{ t("species.variants.noFeatures") }}
          </p>
          <ul
            v-else
            class="grid gap-1"
          >
            <li
              v-for="grant in grants"
              :key="grant.key"
              class="flex items-start gap-2"
            >
              <Icon
                name="ui-sparkle"
                :size="18"
                class="mt-0.5 shrink-0 text-brand"
              />
              <div class="min-w-0">
                <ReferenceName
                  class="font-semibold"
                  :name="references.nameOf(grant.featureAssetId)"
                  :open="references.openerOf(grant.featureAssetId)"
                />
                <span
                  v-if="format.level(grant.minimumCharacterLevel)"
                  class="meta"
                > · {{ format.level(grant.minimumCharacterLevel) }}</span>
                <span
                  v-if="grant.operation !== 'GRANT' && grant.targetFeatureAssetId"
                  class="meta"
                > · {{ t(`species.grantOperations.${grant.operation as 'UPGRADE' | 'REPLACE'}`, { name: references.nameOf(grant.targetFeatureAssetId) }) }}</span>
                <UnavailableNote
                  v-if="warning(grant.featureAssetId)"
                  :reason="warning(grant.featureAssetId)!"
                />
              </div>
            </li>
          </ul>
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads like the species dialog's. */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>

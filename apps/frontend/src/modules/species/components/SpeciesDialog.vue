<script setup lang="ts">
/**
 * One species to look at, in the view the viewer gets. Top: the cover picture (or the species
 * symbol), badges and the short description. Below, each under its own heading: size, speed and
 * other movement as tiles, the granted features (with the character level they wait for), the
 * variants by group (what to choose; each name opens the variant's short overview with its
 * features), age and physique, the description and the text sections. The game master manages
 * the variants of the campaign's own species here: add, edit, a switch "Aktiv" (deactivated ones
 * stay in place, dimmed; nobody chooses them anew, players don't see them) and delete, which only
 * works while nothing uses or links the variant and otherwise offers to deactivate it. Shared by the lists of game master and players; character
 * sheets will open it as well.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, useId } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { blockingUsagesOf, errorMessageKey } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useToast } from "@/core/ui/toast";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useContentReferences, warningOf } from "@/core/content/references";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import ReferenceName from "@/components/content/ReferenceName.vue";

import { archiveSpeciesVariant, purgeSpeciesVariant, restoreSpeciesVariant, type SpeciesVariant } from "../api";
import { speciesAssets, useSpeciesFormat } from "../format";
import { variantVisibility } from "../variants";
import { editableVariantsQuery, speciesQuery, speciesVariantsQuery } from "../queries";
import { useSpeciesI18n } from "../i18n";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  speciesId: string;
  editTo?: RouteLocationRaw;
  /**
   * Where a variant is written (null: a new one in `group`), for those who may change the species;
   * with it the dialog manages the variants (add per group, edit, activate/deactivate, delete).
   */
  variantEditTo?: (variantId: string | null, group?: string) => RouteLocationRaw;
}>();

const { t } = useSpeciesI18n();
const sectionId = useId();
const format = useSpeciesFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => speciesQuery(id, props.speciesId));
const variantsQuery = useCampaignQuery(() => props.campaignId, (id) => speciesVariantsQuery(id, props.speciesId));
const species = computed(() => query.data.value);
const variants = computed<SpeciesVariant[]>(() => variantsQuery.data.value ?? []);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, species.value ? [species.value.assetId] : []),
    enabled: !!species.value,
  })),
);
const cover = computed(() => (species.value ? (covers.data.value?.get(species.value.assetId) ?? null) : null));

/** Features the species and its variants grant, by their current name. */
const references = useContentReferences(
  () => props.campaignId,
  computed(() => (species.value ? speciesAssets(species.value, variants.value) : [])),
);
const { nameOf } = references;
/** A feature that no longer works for the campaign, said to those who may change the species. */
const warning = (assetId: string) => (species.value?.view === "FULL" ? warningOf(references.get(assetId)) : null);

const byOrder = <T extends { displayOrder: number }>(items: readonly T[] | undefined) => [...(items ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
const tiles = computed(() => {
  const it = species.value;
  if (!it) return [];
  return [
    { label: t("species.dialog.size"), value: format.sizes(it.sizeOptions) },
    { label: t("species.dialog.speed"), value: format.speed(it.movementModes) || "–", hint: format.otherMovement(it.movementModes) },
    { label: t("species.dialog.creatureType"), value: format.creatureType(it.creatureType) },
  ];
});
const grants = computed(() => byOrder(species.value?.featureGrants));
/** The game master and editors manage the variants of the campaign's own species here. */
const manages = computed(
  () => !!props.variantEditTo && species.value?.view === "FULL" && species.value.scope === "CAMPAIGN" && species.value.status !== "ARCHIVED",
);
const allVariants = useCampaignQuery(
  () => props.campaignId,
  (id) => editableVariantsQuery(id, props.speciesId),
  () => manages.value,
);
/** Those who manage see deactivated variants in their place too; everybody else what the catalog gives. */
const shownVariants = computed<SpeciesVariant[]>(() => (manages.value && allVariants.data.value ? allVariants.data.value : variants.value));
/** The variant groups with the variants the viewer may read; groups without any are left out. */
const groups = computed(() =>
  byOrder(species.value?.variantGroups)
    .map((group) => ({ ...group, variants: byOrder(shownVariants.value.filter((variant) => variant.variantGroupCode === group.code)) }))
    // Those who may change the species see groups without variants too (nothing to choose from there yet).
    .filter((group) => group.variants.length > 0 || species.value?.view === "FULL"),
);
const isDeactivated = (variant: SpeciesVariant) => variant.view === "FULL" && variant.status === "ARCHIVED";
const opener = useContentOpener();
const openVariant = (variant: SpeciesVariant) => opener.open({ id: variant.assetId, assetType: "SPECIES_VARIANT" });
const toast = useToast();
const errorText = useErrorText();
const queryClient = useQueryClient();
const variantFailure = ref("");
const variantBusy = ref(false);
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveSpeciesVariant>) => archiveSpeciesVariant(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreSpeciesVariant>) => restoreSpeciesVariant(...args) });
const purgeMutation = useMutation({ mutationFn: (args: Parameters<typeof purgeSpeciesVariant>) => purgeSpeciesVariant(...args) });
async function runVariant(work: () => Promise<unknown>): Promise<void> {
  variantFailure.value = "";
  variantBusy.value = true;
  try {
    await work();
  } catch (error) {
    variantFailure.value = errorText(error);
  } finally {
    variantBusy.value = false;
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "species") });
  }
}
/** The switch "Aktiv": deactivating archives the variant (nobody chooses it anew), activating restores it. */
function setActive(variant: SpeciesVariant, active: boolean): Promise<void> {
  if (variant.view !== "FULL") return Promise.resolve();
  if (blocked.value?.id === variant.id && !active) blocked.value = null;
  return runVariant(async () => {
    if (active) {
      await restoreMutation.mutateAsync([props.campaignId, props.speciesId, variant.id, variant.assetVersion]);
      toast.show(t("species.variants.toast.activated", { name: variant.name }));
    } else {
      await archiveMutation.mutateAsync([props.campaignId, props.speciesId, variant.id, variant.assetVersion]);
      toast.show(t("species.variants.toast.deactivated", { name: variant.name }));
    }
  });
}

/** Deleting asks first; refused while something uses or links the variant (named, with "Deaktivieren" beside). */
const toDelete = ref<SpeciesVariant | null>(null);
const blocked = ref<{ id: string; names: string[] } | null>(null);
const deleteOpen = computed({
  get: () => toDelete.value !== null,
  set: (value: boolean) => {
    if (!value) toDelete.value = null;
  },
});
async function confirmDelete(): Promise<void> {
  const variant = toDelete.value;
  if (variant?.view !== "FULL") return;
  variantFailure.value = "";
  variantBusy.value = true;
  try {
    await purgeMutation.mutateAsync([props.campaignId, props.speciesId, variant.id, variant.assetVersion]);
    toast.show(t("species.variants.toast.deleted", { name: variant.name }));
  } catch (error) {
    const names = blockingUsagesOf(error);
    if (names.length || (error as { status?: number }).status === 409) blocked.value = { id: variant.id, names };
    else variantFailure.value = errorText(error);
  } finally {
    toDelete.value = null;
    variantBusy.value = false;
    await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "species") });
  }
}
const physique = computed(() => {
  const profile = species.value?.physicalProfile;
  if (!profile) return [];
  return [
    ...(profile.heightFormula ? [{ label: t("species.dialog.height"), value: profile.heightFormula }] : []),
    ...(profile.weightFormula ? [{ label: t("species.dialog.weight"), value: profile.weightFormula }] : []),
  ];
});
const age = computed(() => (species.value?.ageProfile ? format.age(species.value.ageProfile) : ""));
/** Text sections with their rendered text. */
const sections = computed(() => {
  const it = species.value;
  if (!it) return [];
  const html = new Map(it.textSectionsHtml.map((section) => [section.key, section.contentHtml]));
  return byOrder(it.textSections).map((section) => ({ ...section, html: html.get(section.key) ?? "" }));
});

// i18n-dynamic: species.grantOperations.*, species.source.*
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="species?.name ?? t('species.dialog.title')"
    width="720px"
  >
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-5 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <Skeleton
            shape="block"
            height="9rem"
          />
          <div class="grid content-start gap-3">
            <Skeleton shape="chip" />
            <Skeleton
              shape="text"
              :lines="3"
            />
          </div>
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <div
        v-else-if="species"
        class="grid gap-6"
      >
        <div class="grid gap-5 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <div class="mx-auto flex aspect-square w-36 items-center justify-center overflow-hidden rounded-card border border-line bg-parchment-sunk sm:w-full">
            <MediaImage
              v-if="cover"
              :campaign-id="campaignId"
              :media-id="cover.mediaId"
              :alt="cover.altText ?? ''"
              variant="display"
              fit="contain"
              class="size-full p-2"
            />
            <Icon
              v-else
              name="nav-spezies"
              :size="56"
              class="text-brand"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-3">
            <div class="flex flex-wrap gap-2">
              <Badge
                :tone="species.scope === 'SYSTEM' ? 'gold' : 'violet'"
                :icon="species.scope === 'SYSTEM' ? 'orig-buch' : 'aktion-bearbeiten'"
              >
                {{ t(`species.source.${species.scope}`) }}
              </Badge>
              <StatusBadge
                v-if="species.view === 'FULL' && species.status !== 'ACTIVE'"
                :status="species.status"
              />
            </div>
            <p
              v-if="species.summary"
              class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ species.summary }}
            </p>
            <p
              v-else-if="!species.descriptionHtml"
              class="border-t border-gold-soft pt-3 text-ink-2"
            >
              {{ t("species.dialog.noDescription") }}
            </p>
          </div>
        </div>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-values`"
        >
          <h3
            :id="`${sectionId}-values`"
            class="dialog-heading"
          >
            {{ t("species.dialog.values") }}
          </h3>
          <ul class="grid gap-2 sm:grid-cols-3">
            <li
              v-for="tile in tiles"
              :key="tile.label"
              class="card-sunk flex flex-col px-3 py-2"
            >
              <span class="text-[0.8125rem] text-ink-2">{{ tile.label }}</span>
              <span class="font-heading text-[1.125rem] leading-tight font-bold text-heading">{{ tile.value }}</span>
              <span
                v-if="tile.hint"
                class="meta"
              >{{ tile.hint }}</span>
            </li>
          </ul>
        </section>

        <section
          v-if="grants.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-grants`"
        >
          <h3
            :id="`${sectionId}-grants`"
            class="dialog-heading"
          >
            {{ t("species.dialog.grants") }}
          </h3>
          <ul class="grid gap-1">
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
                  :name="nameOf(grant.featureAssetId)"
                  :open="references.openerOf(grant.featureAssetId)"
                />
                <span
                  v-if="format.level(grant.minimumCharacterLevel)"
                  class="meta"
                > · {{ format.level(grant.minimumCharacterLevel) }}</span>
                <span
                  v-if="grant.operation !== 'GRANT' && grant.targetFeatureAssetId"
                  class="meta"
                > · {{ t(`species.grantOperations.${grant.operation as 'UPGRADE' | 'REPLACE'}`, { name: nameOf(grant.targetFeatureAssetId) }) }}</span>
                <UnavailableNote
                  v-if="warning(grant.featureAssetId)"
                  :reason="warning(grant.featureAssetId)!"
                />
              </div>
            </li>
          </ul>
        </section>

        <section
          v-for="group in groups"
          :key="group.code"
          class="grid gap-3"
          :aria-labelledby="`${sectionId}-group-${group.code}`"
        >
          <h3
            :id="`${sectionId}-group-${group.code}`"
            class="dialog-heading"
          >
            {{ group.name }}
          </h3>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="meta">
              {{ format.groupChoice(group) }}
            </p>
            <BaseButton
              v-if="manages"
              size="sm"
              variant="ghost"
              icon="aktion-hinzufuegen"
              :to="variantEditTo!(null, group.code)"
              :aria-label="t('species.variants.addTo', { group: group.name })"
            >
              {{ t("species.variants.add") }}
            </BaseButton>
          </div>
          <p
            v-if="!group.variants.length"
            class="text-ink-2"
          >
            {{ t("species.variants.emptyGroup") }}
          </p>
          <article
            v-for="variant in group.variants"
            :key="variant.id"
            class="grid gap-2 rounded-card border px-4 py-3"
            :class="isDeactivated(variant) ? 'border-dashed border-line-strong bg-parchment-sunk' : 'border-line bg-parchment-card'"
          >
            <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
              <div
                class="min-w-0 flex-1"
                :class="isDeactivated(variant) && 'opacity-80'"
              >
                <div class="flex flex-wrap items-center gap-2">
                  <h4 class="font-heading text-[1.0625rem] font-bold text-heading">
                    <ReferenceName
                      :name="variant.name"
                      :open="() => openVariant(variant)"
                    />
                  </h4>
                  <template v-if="variant.view === 'FULL' && species">
                    <Badge
                      v-if="isDeactivated(variant)"
                      tone="sand"
                    >
                      {{ t("species.variants.deactivated") }}
                    </Badge>
                    <StatusBadge
                      v-else-if="variant.status !== 'ACTIVE'"
                      :status="variant.status"
                    />
                    <VisibilityLabel
                      :value="variantVisibility(species, variant)"
                      short
                      :size="16"
                      class="text-[0.8125rem] text-ink-2"
                    />
                  </template>
                </div>
                <p
                  v-if="variant.summary"
                  class="text-ink-2"
                >
                  {{ variant.summary }}
                </p>
              </div>
              <div
                v-if="manages"
                class="flex items-center gap-1"
              >
                <ToggleSwitch
                  :model-value="!isDeactivated(variant)"
                  :label="t('species.variants.active')"
                  :aria-label="t('species.variants.activeOf', { name: variant.name })"
                  :disabled="variantBusy"
                  @update:model-value="setActive(variant, $event)"
                />
                <!-- Deactivated variants can't change; the place stays so the switches line up. -->
                <span
                  v-if="isDeactivated(variant)"
                  class="inline-block size-9"
                  aria-hidden="true"
                />
                <IconButton
                  v-else
                  icon="aktion-bearbeiten"
                  size="sm"
                  :label="t('species.variants.edit', { name: variant.name })"
                  :to="variantEditTo!(variant.id)"
                />
                <IconButton
                  icon="aktion-loeschen"
                  size="sm"
                  :label="t('species.variants.delete', { name: variant.name })"
                  :disabled="variantBusy"
                  @click="blocked = null; toDelete = variant"
                />
              </div>
            </div>
            <div
              v-if="blocked?.id === variant.id"
              role="alert"
              class="grid gap-2 rounded-control bg-danger-soft px-4 py-3 text-ink"
            >
              <p>
                {{
                  blocked.names.length
                    ? t("species.variants.blocked", { name: variant.name, names: blocked.names.join(", ") })
                    : t("species.variants.blockedUnnamed", { name: variant.name })
                }}
              </p>
              <div class="flex flex-wrap gap-2">
                <BaseButton
                  v-if="!isDeactivated(variant)"
                  size="sm"
                  variant="primary"
                  :disabled="variantBusy"
                  @click="setActive(variant, false)"
                >
                  {{ t("species.variants.deactivate") }}
                </BaseButton>
                <BaseButton
                  size="sm"
                  variant="ghost"
                  @click="blocked = null"
                >
                  {{ t("common.actions.cancel") }}
                </BaseButton>
              </div>
            </div>
          </article>
        </section>

        <InfoNote
          v-if="variantFailure"
          tone="danger"
          announce
        >
          {{ variantFailure }}
        </InfoNote>

        <section
          v-if="age || physique.length || species.ageProfile?.notes || species.physicalProfile?.notes"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-details`"
        >
          <h3
            :id="`${sectionId}-details`"
            class="dialog-heading"
          >
            {{ t("species.dialog.details") }}
          </h3>
          <dl class="grid gap-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <template v-if="age || species.ageProfile?.notes">
              <dt class="font-semibold">
                {{ t("species.dialog.age") }}
              </dt>
              <dd>
                {{ age }}
                <span
                  v-if="species.ageProfile?.notes"
                  class="block text-ink-2"
                >{{ species.ageProfile.notes }}</span>
              </dd>
            </template>
            <template
              v-for="row in physique"
              :key="row.label"
            >
              <dt class="font-semibold">
                {{ row.label }}
              </dt>
              <dd>{{ row.value }}</dd>
            </template>
            <template v-if="species.physicalProfile?.notes">
              <dt class="font-semibold">
                {{ t("species.dialog.physique") }}
              </dt>
              <dd>{{ species.physicalProfile.notes }}</dd>
            </template>
          </dl>
        </section>

        <section
          v-if="species.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("species.dialog.description") }}
          </h3>
          <SafeHtml :html="species.descriptionHtml" />
        </section>

        <section
          v-for="section in sections"
          :key="section.key"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-section-${section.key}`"
        >
          <h3
            :id="`${sectionId}-section-${section.key}`"
            class="dialog-heading"
          >
            {{ section.title }}
          </h3>
          <SafeHtml :html="section.html" />
        </section>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <span />
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="editTo && species?.view === 'FULL' && species.scope === 'CAMPAIGN' && species.status !== 'ARCHIVED'"
          icon="aktion-bearbeiten"
          :to="editTo"
        >
          {{ t("species.actions.edit") }}
        </BaseButton>
        <BaseButton @click="open = false">
          {{ t("common.actions.close") }}
        </BaseButton>
      </div>
    </template>
  </ModalDialog>
  <ModalDialog
    v-model="deleteOpen"
    :title="t('species.variants.deleteTitle', { name: toDelete?.name ?? '' })"
    :busy="variantBusy"
  >
    <p>{{ t("species.variants.deleteText") }}</p>
    <template #footer>
      <BaseButton
        :disabled="variantBusy"
        @click="toDelete = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="aktion-loeschen"
        :loading="variantBusy"
        @click="confirmDelete"
      >
        {{ t("species.variants.deleteConfirm") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

<style scoped>
/* Section heads like the spell dialog's: serif in the brand colour over a fine golden rule. */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>

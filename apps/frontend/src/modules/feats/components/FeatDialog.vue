<script setup lang="ts">
/**
 * One feat to look at, in the view the viewer gets. Top: the cover picture (or the feats symbol),
 * category, badges (minimum level, repeatability, status) and the short description. Below, each
 * under its own heading: prerequisites as a sentence, the choices a character makes, the features
 * the feat grants (by their current name) and the description. Shared by the lists of game master
 * and players; character sheets will open it as well.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentReferences, warningOf } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import ReferenceName from "@/components/content/ReferenceName.vue";

import { prerequisiteAssets, useFeatFormat } from "../format";
import { FEAT_CATEGORY_TONE } from "../model";
import { featQuery } from "../queries";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  featId: string;
  /** Where "Bearbeiten" leads (game master and editors, own feats); none: no such button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const { number } = useFormat();
const sectionId = useId();
const format = useFeatFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => featQuery(id, props.featId));
const feat = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, feat.value ? [feat.value.assetId] : []),
    enabled: !!feat.value,
  })),
);
const cover = computed(() => (feat.value ? (covers.data.value?.get(feat.value.assetId) ?? null) : null));

/** Classes, species and feats of the prerequisites and the granted features, by their current name. */
const referenced = computed(() => {
  const it = feat.value;
  if (!it) return [];
  return [
    ...prerequisiteAssets(it.prerequisites),
    ...it.featureGrants.flatMap((grant) => [grant.featureAssetId, ...(grant.targetFeatureAssetId ? [grant.targetFeatureAssetId] : [])]),
    ...it.choices.flatMap((choice) => choice.options.flatMap((option) => (option.linkedAssetId ? [option.linkedAssetId] : []))),
  ];
});
const references = useContentReferences(() => props.campaignId, referenced);
const { nameOf } = references;

const prerequisites = computed(() => {
  const it = feat.value;
  if (!it) return [];
  return [
    ...(it.minimumCharacterLevel ? [t("feats.prerequisites.level", { level: number(it.minimumCharacterLevel) })] : []),
    ...(it.prerequisites ? [format.prerequisite(it.prerequisites, references.inlineNameOf)] : []),
  ];
});
const choices = computed(() => [...(feat.value?.choices ?? [])].sort((a, b) => a.displayOrder - b.displayOrder));
const grants = computed(() => [...(feat.value?.featureGrants ?? [])].sort((a, b) => a.displayOrder - b.displayOrder));

// i18n-dynamic: feats.choiceTypes.*, feats.grantOperations.*
/** Type and number of a choice; the type only when the label doesn't already say it. */
const choiceDetails = (choice: (typeof choices.value)[number]) => {
  const type = t(`feats.choiceTypes.${choice.choiceType}`);
  return [...(type === choice.label ? [] : [type]), howMany(choice)].join(" · ");
};
const howMany = (choice: { minimumSelections: number; maximumSelections: number }) =>
  choice.minimumSelections === choice.maximumSelections
    ? t("feats.dialog.choose", { count: number(choice.maximumSelections) })
    : t("feats.dialog.chooseRange", { min: number(choice.minimumSelections), max: number(choice.maximumSelections) });
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="feat?.name ?? t('feats.dialog.title')"
    width="680px"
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
        v-else-if="feat"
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
              name="nav-talente"
              :size="56"
              class="text-brand"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-3">
            <div class="flex flex-wrap gap-2">
              <Badge :tone="FEAT_CATEGORY_TONE[feat.category]">
                {{ t(`feats.categories.${feat.category}`) }}
              </Badge>
              <Badge
                v-if="feat.minimumCharacterLevel"
                tone="outline"
                icon="ui-star"
              >
                {{ t("feats.fromLevel", { level: number(feat.minimumCharacterLevel) }) }}
              </Badge>
              <Badge
                v-if="feat.repeatability.mode !== 'ONCE'"
                tone="sand"
                icon="ui-refresh"
              >
                {{ format.repeatability(feat.repeatability) }}
              </Badge>
              <StatusBadge
                v-if="feat.view === 'FULL' && feat.status !== 'ACTIVE'"
                :status="feat.status"
              />
            </div>
            <p
              v-if="feat.summary"
              class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ feat.summary }}
            </p>
            <p
              v-else-if="!feat.descriptionHtml"
              class="border-t border-gold-soft pt-3 text-ink-2"
            >
              {{ t("feats.dialog.noDescription") }}
            </p>
          </div>
        </div>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-prerequisites`"
        >
          <h3
            :id="`${sectionId}-prerequisites`"
            class="dialog-heading"
          >
            {{ t("feats.dialog.prerequisites") }}
          </h3>
          <ul
            v-if="prerequisites.length"
            class="grid gap-1"
          >
            <li
              v-for="(line, index) in prerequisites"
              :key="index"
              class="flex items-start gap-2"
            >
              <Icon
                name="ui-check-circle"
                :size="18"
                class="mt-0.5 shrink-0 text-brand"
              />
              <span>{{ line }}</span>
            </li>
          </ul>
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("feats.dialog.noPrerequisites") }}
          </p>
          <p
            v-if="prerequisites.length && feat.prerequisiteCheckMode === 'CONTINUOUS'"
            class="meta"
          >
            {{ t("feats.dialog.continuous") }}
          </p>
        </section>

        <section
          v-if="choices.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-choices`"
        >
          <h3
            :id="`${sectionId}-choices`"
            class="dialog-heading"
          >
            {{ t("feats.dialog.choices") }}
          </h3>
          <ul class="grid gap-3">
            <li
              v-for="choice in choices"
              :key="choice.key"
            >
              <p>
                <span class="font-semibold">{{ choice.label }}</span>
                <span class="meta"> · {{ choiceDetails(choice) }}</span>
              </p>
              <p
                v-if="choice.options.length"
                class="text-ink-2"
              >
                {{ choice.options.map((option) => (option.linkedAssetId ? nameOf(option.linkedAssetId) : option.label)).join(", ") }}
              </p>
              <p
                v-else-if="choice.optionFilter"
                class="text-ink-2"
              >
                {{ t("feats.dialog.fromCatalog") }}
              </p>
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
            {{ t("feats.dialog.grants") }}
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
                  v-if="grant.operation !== 'GRANT' && grant.targetFeatureAssetId"
                  class="meta"
                > · {{ t(`feats.grantOperations.${grant.operation as 'UPGRADE' | 'REPLACE'}`, { name: nameOf(grant.targetFeatureAssetId) }) }}</span>
                <UnavailableNote
                  v-if="feat.view === 'FULL' && warningOf(references.get(grant.featureAssetId))"
                  :reason="warningOf(references.get(grant.featureAssetId))!"
                />
              </div>
            </li>
          </ul>
        </section>

        <section
          v-if="feat.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("feats.dialog.description") }}
          </h3>
          <SafeHtml :html="feat.descriptionHtml" />
        </section>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <BaseButton
        v-if="editTo && feat?.view === 'FULL' && feat.scope === 'CAMPAIGN' && feat.status !== 'ARCHIVED'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("feats.editor.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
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

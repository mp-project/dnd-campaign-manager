<script setup lang="ts">
/**
 * One background to look at, in the view the viewer gets. Top: the cover picture (or the
 * backgrounds symbol), badges and the short description. Below, each under its own heading: the
 * ability score increases, proficiencies, feat, granted features, starting equipment, the
 * description, the text sections (GM-only ones marked; players never get them) and the tables to
 * roll personality traits, ideals, bonds and flaws on. Shared by the lists of game master and
 * players; character sheets will open it as well.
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

import { backgroundAssets, useBackgroundFormat } from "../format";
import { backgroundQuery } from "../queries";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  backgroundId: string;
  /** Where "Bearbeiten" leads (game master and editors, own backgrounds); none: no such button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const { number } = useFormat();
const sectionId = useId();
const format = useBackgroundFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => backgroundQuery(id, props.backgroundId));
const background = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, background.value ? [background.value.assetId] : []),
    enabled: !!background.value,
  })),
);
const cover = computed(() => (background.value ? (covers.data.value?.get(background.value.assetId) ?? null) : null));

/** Tools, feats, features and items the background names, by their current name. */
const references = useContentReferences(() => props.campaignId, computed(() => (background.value ? backgroundAssets(background.value) : [])));
const { nameOf } = references;

const byOrder = <T extends { displayOrder: number }>(items: readonly T[] | undefined) => [...(items ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
const abilities = computed(() => (background.value ? format.abilityRule(background.value.abilityRule) : ""));
const proficiencies = computed(() => byOrder(background.value?.proficiencyGrants));
const feats = computed(() => byOrder(background.value?.featGrants));
const grants = computed(() => byOrder(background.value?.featureGrants));
const equipment = computed(() => byOrder(background.value?.equipmentOptions));
const tables = computed(() => byOrder(background.value?.promptTables));
/** Text sections with their rendered text. */
const sections = computed(() => {
  const it = background.value;
  if (!it) return [];
  const html = new Map(it.sectionsHtml.map((section) => [section.key, section.contentHtml]));
  return byOrder(it.sections).map((section) => ({ ...section, html: html.get(section.key) ?? "" }));
});
const roll = (option: { rollMin: number | null; rollMax: number | null }) =>
  option.rollMin === null ? "" : option.rollMin === option.rollMax ? number(option.rollMin) : `${number(option.rollMin)}–${number(option.rollMax ?? option.rollMin)}`;
/** A feature that no longer works for the campaign, said to those who may change the background. */
const warning = (assetId: string) => (background.value?.view === "FULL" ? warningOf(references.get(assetId)) : null);

// i18n-dynamic: backgrounds.proficiencyTypes.*, backgrounds.grantOperations.*, backgrounds.promptTypes.*, backgrounds.source.*
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="background?.name ?? t('backgrounds.dialog.title')"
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
        v-else-if="background"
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
              name="nav-hintergruende"
              :size="56"
              class="text-brand"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-3">
            <div class="flex flex-wrap gap-2">
              <Badge
                :tone="background.scope === 'SYSTEM' ? 'gold' : 'violet'"
                :icon="background.scope === 'SYSTEM' ? 'orig-buch' : 'aktion-bearbeiten'"
              >
                {{ t(`backgrounds.source.${background.scope}`) }}
              </Badge>
              <Badge
                v-if="background.customizationMode === 'RULESET_CUSTOMIZABLE'"
                tone="sand"
              >
                {{ t("backgrounds.customizable") }}
              </Badge>
              <StatusBadge
                v-if="background.view === 'FULL' && background.status !== 'ACTIVE'"
                :status="background.status"
              />
            </div>
            <p
              v-if="background.summary"
              class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ background.summary }}
            </p>
            <p
              v-else-if="!background.descriptionHtml"
              class="border-t border-gold-soft pt-3 text-ink-2"
            >
              {{ t("backgrounds.dialog.noDescription") }}
            </p>
          </div>
        </div>

        <section
          v-if="abilities || proficiencies.length || feats.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-gains`"
        >
          <h3
            :id="`${sectionId}-gains`"
            class="dialog-heading"
          >
            {{ t("backgrounds.dialog.gains") }}
          </h3>
          <dl class="grid gap-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <template v-if="abilities">
              <dt class="font-semibold">
                {{ t("backgrounds.dialog.abilities") }}
              </dt>
              <dd>{{ abilities }}</dd>
            </template>
            <template
              v-for="grant in proficiencies"
              :key="grant.key"
            >
              <dt class="font-semibold">
                {{ t(`backgrounds.proficiencyTypes.${grant.type}`) }}
              </dt>
              <dd>{{ format.proficiency(grant, references.inlineNameOf) }}</dd>
            </template>
            <template
              v-for="grant in feats"
              :key="grant.key"
            >
              <dt class="font-semibold">
                {{ t("backgrounds.dialog.feat") }}
              </dt>
              <dd>{{ format.feat(grant, references.inlineNameOf) }}</dd>
            </template>
          </dl>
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
            {{ t("backgrounds.dialog.grants") }}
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
                > · {{ t(`backgrounds.grantOperations.${grant.operation as 'UPGRADE' | 'REPLACE'}`, { name: nameOf(grant.targetFeatureAssetId) }) }}</span>
                <UnavailableNote
                  v-if="warning(grant.featureAssetId)"
                  :reason="warning(grant.featureAssetId)!"
                />
              </div>
            </li>
          </ul>
        </section>

        <section
          v-if="equipment.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-equipment`"
        >
          <h3
            :id="`${sectionId}-equipment`"
            class="dialog-heading"
          >
            {{ t("backgrounds.dialog.equipment") }}
          </h3>
          <p
            v-if="equipment.length > 1"
            class="meta"
          >
            {{ t("backgrounds.dialog.equipmentChoose") }}
          </p>
          <ul class="grid gap-2">
            <li
              v-for="option in equipment"
              :key="option.code"
            >
              <span class="font-semibold">{{ option.name }}</span>
              <span class="text-ink-2">: {{ format.equipment(option, references.inlineNameOf) }}</span>
            </li>
          </ul>
        </section>

        <section
          v-if="background.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("backgrounds.dialog.description") }}
          </h3>
          <SafeHtml :html="background.descriptionHtml" />
        </section>

        <section
          v-for="section in sections"
          :key="section.key"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-section-${section.key}`"
        >
          <h3
            :id="`${sectionId}-section-${section.key}`"
            class="dialog-heading flex items-center gap-2"
          >
            {{ section.title }}
            <Badge
              v-if="section.gmOnly"
              tone="neutral"
              icon="ui-lock"
            >
              {{ t("backgrounds.dialog.gmOnly") }}
            </Badge>
          </h3>
          <SafeHtml :html="section.html" />
        </section>

        <section
          v-for="table in tables"
          :key="table.key"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-table-${table.key}`"
        >
          <h3
            :id="`${sectionId}-table-${table.key}`"
            class="dialog-heading"
          >
            {{ table.title }}
          </h3>
          <table class="table">
            <thead>
              <tr>
                <th
                  v-if="table.rollDie"
                  scope="col"
                  class="w-20"
                >
                  {{ t("backgrounds.dialog.die", { faces: number(table.rollDie) }) }}
                </th>
                <th scope="col">
                  {{ t(`backgrounds.promptTypes.${table.promptType}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(option, index) in table.options"
                :key="index"
              >
                <td
                  v-if="table.rollDie"
                  class="num"
                >
                  {{ roll(option) }}
                </td>
                <td>{{ option.text }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <BaseButton
        v-if="editTo && background?.view === 'FULL' && background.scope === 'CAMPAIGN' && background.status !== 'ARCHIVED'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("backgrounds.editor.edit") }}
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

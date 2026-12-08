<script setup lang="ts">
/**
 * One subclass to look at, in the view the viewer gets: its class and the level it is chosen at,
 * badges and the short description; then a table by level with the features it grants, the spells
 * it gives and its own columns; its spellcasting (a class without one), the choices and the
 * description. The body of peeks and pinned windows of `SUBCLASS`, opened from the class dialog.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { provideContentChain } from "@/core/content/contentChain";
import { useContentReferences, warningOf } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { useClassFormat } from "../format";
import { subclassQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  subclassId: string;
}>();

const { t } = useAppI18n();
const { number } = useFormat();
const rules = useRuleLabels();
const sectionId = useId();
const format = useClassFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => subclassQuery(id, props.subclassId));
const item = computed(() => query.data.value);
provideContentChain(() => item.value?.assetId);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, item.value ? [item.value.assetId] : []),
    enabled: !!item.value,
  })),
);
const cover = computed(() => (item.value ? (covers.data.value?.get(item.value.assetId) ?? null) : null));

const references = useContentReferences(
  () => props.campaignId,
  () => {
    const it = item.value;
    if (!it) return [];
    return [
      it.classAssetId,
      ...it.levels.flatMap((level) =>
        level.featureGrants.flatMap((grant) => [grant.featureAssetId, ...(grant.targetFeatureAssetId ? [grant.targetFeatureAssetId] : [])]),
      ),
      ...it.spellGrants.map((grant) => grant.spellAssetId),
      ...it.choices.flatMap((choice) => choice.options.flatMap((option) => (option.linkedAssetId ? [option.linkedAssetId] : []))),
      ...(it.spellcasting?.spellListAssetId ? [it.spellcasting.spellListAssetId] : []),
    ];
  },
);
const { nameOf } = references;
const warning = (assetId: string) => (item.value?.view === "FULL" ? warningOf(references.get(assetId)) : null);
/** Who sees it: global ones everybody, own ones once released. */
const visibility = computed(() => (item.value?.view === "FULL" && (item.value.scope === "SYSTEM" || item.value.releasedToPlayers) ? "all" : "gm"));

const tracks = computed(() => format.ordered(item.value?.progressionTracks ?? []));
const spellGrants = computed(() => format.ordered(item.value?.spellGrants ?? []));
/** The levels at which the subclass adds something: features, spells or a value of its columns. */
const rows = computed(() => {
  const it = item.value;
  if (!it) return [];
  const levels = new Set<number>([
    ...it.levels.filter((entry) => entry.featureGrants.length).map((entry) => entry.level),
    ...spellGrants.value.map((grant) => grant.level),
    ...tracks.value.flatMap((track) => track.values.map((entry) => entry.level)),
  ]);
  return [...levels]
    .sort((a, b) => a - b)
    .map((level) => ({
      level,
      grants: format.ordered(it.levels.find((entry) => entry.level === level)?.featureGrants ?? []),
      spells: spellGrants.value.filter((grant) => grant.level === level),
      values: tracks.value.map((track) => format.trackValue(track, track.values.find((entry) => entry.level === level)?.value)),
    }));
});

const spellcasting = computed(() => item.value?.spellcasting ?? null);

// i18n-dynamic: classes.choiceTypes.*, classes.grantOperations.*, classes.subclasses.spellModes.*
const choices = computed(() =>
  format.ordered(item.value?.choices ?? []).map((choice) => ({
    key: choice.key,
    title: [
      ...(choice.level ? [t("classes.dialog.fromLevel", { level: number(choice.level) })] : []),
      t(`classes.choiceTypes.${choice.choiceType}`),
      choice.minimumSelections === choice.maximumSelections
        ? t("classes.dialog.choose", { count: number(choice.maximumSelections) })
        : t("classes.dialog.chooseRange", { min: number(choice.minimumSelections), max: number(choice.maximumSelections) }),
    ].join(" · "),
    options: choice.options.map((option) => (option.linkedAssetId ? nameOf(option.linkedAssetId) : option.label)),
  })),
);
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-3">
          <Skeleton shape="chip" />
          <Skeleton
            shape="text"
            :lines="4"
          />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <div
        v-else-if="item"
        class="grid gap-6"
      >
        <div class="grid gap-5 @md:grid-cols-[7rem_minmax(0,1fr)]">
          <div class="mx-auto flex aspect-square w-28 items-center justify-center overflow-hidden rounded-card border border-line bg-parchment-sunk @md:w-full">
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
              name="nav-klassen"
              :size="48"
              class="text-brand"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-3">
            <p class="meta">
              {{ t("classes.subclasses.of", { name: nameOf(item.classAssetId), level: number(item.selectionLevel) }) }}
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <Badge
                :tone="item.scope === 'SYSTEM' ? 'gold' : 'violet'"
                :icon="item.scope === 'SYSTEM' ? 'orig-buch' : 'aktion-bearbeiten'"
              >
                {{ t(`classes.source.${item.scope}`) }}
              </Badge>
              <Badge
                v-if="spellcasting"
                tone="blue"
                icon="ui-sparkle"
              >
                {{ format.casting(spellcasting.castingType) }}
              </Badge>
              <template v-if="item.view === 'FULL'">
                <StatusBadge
                  v-if="item.status !== 'ACTIVE'"
                  :status="item.status"
                />
                <VisibilityLabel
                  :value="visibility"
                  short
                  :size="16"
                  class="text-[0.8125rem] text-ink-2"
                />
              </template>
            </div>
            <p
              v-if="item.summary"
              class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ item.summary }}
            </p>
          </div>
        </div>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-levels`"
        >
          <h3
            :id="`${sectionId}-levels`"
            class="dialog-heading"
          >
            {{ t("classes.dialog.features") }}
          </h3>
          <p
            v-if="!rows.length"
            class="text-ink-2"
          >
            {{ t("classes.subclasses.noFeatures") }}
          </p>
          <div
            v-else
            class="overflow-x-auto"
          >
            <table class="table">
              <thead>
                <tr>
                  <th
                    scope="col"
                    class="w-16"
                  >
                    {{ t("classes.dialog.level") }}
                  </th>
                  <th scope="col">
                    {{ t("classes.dialog.features") }}
                  </th>
                  <th
                    v-if="spellGrants.length"
                    scope="col"
                  >
                    {{ t("classes.subclasses.spells") }}
                  </th>
                  <th
                    v-for="track in tracks"
                    :key="track.key"
                    scope="col"
                  >
                    {{ track.label }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in rows"
                  :key="row.level"
                >
                  <td class="num">
                    {{ number(row.level) }}
                  </td>
                  <td>
                    <span
                      v-if="!row.grants.length"
                      class="text-ink-3"
                    >–</span>
                    <ul
                      v-else
                      class="grid gap-0.5"
                    >
                      <li
                        v-for="grant in row.grants"
                        :key="grant.key"
                      >
                        <ReferenceName
                          :name="nameOf(grant.featureAssetId)"
                          :open="references.openerOf(grant.featureAssetId)"
                        />
                        <span
                          v-if="grant.grantOperation !== 'GRANT' && grant.targetFeatureAssetId"
                          class="meta"
                        > · {{ t(`classes.grantOperations.${grant.grantOperation as 'UPGRADE' | 'REPLACE'}`, { name: nameOf(grant.targetFeatureAssetId) }) }}</span>
                        <UnavailableNote
                          v-if="warning(grant.featureAssetId)"
                          :reason="warning(grant.featureAssetId)!"
                        />
                      </li>
                    </ul>
                  </td>
                  <td v-if="spellGrants.length">
                    <span
                      v-if="!row.spells.length"
                      class="text-ink-3"
                    >–</span>
                    <ul
                      v-else
                      class="grid gap-0.5"
                    >
                      <li
                        v-for="grant in row.spells"
                        :key="grant.key"
                      >
                        <ReferenceName
                          :name="nameOf(grant.spellAssetId)"
                          :open="references.openerOf(grant.spellAssetId)"
                        />
                        <span
                          v-if="grant.mode === 'ADDED_TO_LIST'"
                          class="meta"
                        > · {{ t(`classes.subclasses.spellModes.${grant.mode}`) }}</span>
                      </li>
                    </ul>
                  </td>
                  <td
                    v-for="(value, index) in row.values"
                    :key="tracks[index]?.key"
                    class="num"
                  >
                    {{ value }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p
            v-if="spellGrants.some((grant) => grant.mode === 'ALWAYS_PREPARED')"
            class="meta"
          >
            {{ t("classes.subclasses.alwaysPreparedHint") }}
          </p>
        </section>

        <section
          v-if="spellcasting"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-spellcasting`"
        >
          <h3
            :id="`${sectionId}-spellcasting`"
            class="dialog-heading"
          >
            {{ t("classes.dialog.spellcasting") }}
          </h3>
          <dl class="grid gap-x-4 gap-y-1 @md:grid-cols-[9rem_minmax(0,1fr)]">
            <dt class="text-ink-2">
              {{ t("classes.dialog.spellcastingAbility") }}
            </dt>
            <dd>{{ rules.ability(spellcasting.spellcastingAbility) }}</dd>
            <dt class="text-ink-2">
              {{ t("classes.dialog.spellcastingFrom") }}
            </dt>
            <dd>{{ number(spellcasting.unlockLevel) }}</dd>
            <dt class="text-ink-2">
              {{ t("classes.dialog.preparation") }}
            </dt>
            <!-- i18n-dynamic: classes.preparation.*, classes.ritualModes.* -->
            <dd>{{ t(`classes.preparation.${spellcasting.preparationMode}`) }}</dd>
            <template v-if="spellcasting.ritualMode">
              <dt class="text-ink-2">
                {{ t("classes.dialog.ritual") }}
              </dt>
              <dd>{{ t(`classes.ritualModes.${spellcasting.ritualMode}`) }}</dd>
            </template>
            <template v-if="spellcasting.spellListAssetId">
              <dt class="text-ink-2">
                {{ t("classes.dialog.spellList") }}
              </dt>
              <dd>
                <ReferenceName
                  :name="nameOf(spellcasting.spellListAssetId)"
                  :open="references.openerOf(spellcasting.spellListAssetId)"
                />
              </dd>
            </template>
          </dl>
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
            {{ t("classes.dialog.choices") }}
          </h3>
          <ul class="grid gap-2">
            <li
              v-for="choice in choices"
              :key="choice.key"
            >
              <p class="font-semibold">
                {{ choice.title }}
              </p>
              <p
                v-if="choice.options.length"
                class="text-ink-2"
              >
                {{ choice.options.join(", ") }}
              </p>
            </li>
          </ul>
        </section>

        <section
          v-if="item.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("classes.dialog.description") }}
          </h3>
          <SafeHtml :html="item.descriptionHtml" />
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads like the class dialog's: serif in the brand colour over a fine golden rule. */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>

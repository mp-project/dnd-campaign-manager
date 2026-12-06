<script setup lang="ts">
/**
 * One class to look at, in the view the viewer gets. Top: the cover picture (or the classes
 * symbol), source, kind of spellcasting, status and the short description; tiles with hit die, hit
 * points, primary ability and saving throws. Below, each under its own heading: proficiencies
 * (starting class and as another class), starting equipment, the class table (proficiency bonus,
 * features by their current name, the class's own columns), spellcasting with its table, the
 * choices, multiclassing, the subclasses and the description. Shared by the list's dialog, peeks
 * and pinned windows; character sheets will open it as well.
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
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useRuleset } from "@/core/campaign/campaign";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentReferences, warningOf } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { classAssets, useClassFormat } from "../format";
import { CASTING_TONE } from "../model";
import { classQuery, classSubclassesQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  classId: string;
}>();

const { t } = useAppI18n();
const { number } = useFormat();
const rules = useRuleLabels();
const sectionId = useId();
const format = useClassFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => classQuery(id, props.classId));
const item = computed(() => query.data.value);
const subclassesQuery = useCampaignQuery(() => props.campaignId, (id) => classSubclassesQuery(id, props.classId));
const subclasses = computed(() => [...(subclassesQuery.data.value?.data ?? [])].sort((a, b) => a.displayOrder - b.displayOrder));
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, item.value ? [item.value.assetId] : []),
    enabled: !!item.value,
  })),
);
const cover = computed(() => (item.value ? (covers.data.value?.get(item.value.assetId) ?? null) : null));
// The proficiency bonus per level comes from the campaign's ruleset.
const { campaign } = useCurrentCampaign();
const ruleset = useRuleset(() => campaign.value?.rulesetId);
const bonusOf = (level: number) => ruleset.data.value?.levelProgressions.find((entry) => entry.characterLevel === level)?.proficiencyBonus;

const references = useContentReferences(() => props.campaignId, () => (item.value ? classAssets(item.value) : []));
const { nameOf } = references;
const warning = (assetId: string) => (item.value?.view === "FULL" ? warningOf(references.get(assetId)) : null);

const saves = computed(() =>
  (item.value?.proficiencies ?? [])
    .filter((rule) => rule.acquisitionMode === "STARTING_CLASS" && rule.proficiencyType === "SAVING_THROW" && rule.selectionMode === "FIXED")
    .flatMap((rule) => rule.options.flatMap((option) => (option.code ? [option.code] : []))),
);
const tiles = computed(() => {
  const it = item.value;
  if (!it) return [];
  return [
    { label: t("classes.dialog.hitDie"), value: format.hitDie(it.hitDie) },
    {
      label: t("classes.dialog.hitPoints"),
      value: number(it.firstLevelHitPoints),
      hint: t("classes.dialog.hitPointsValue", { first: number(it.firstLevelHitPoints), perLevel: number(it.fixedHitPointsPerLevel) }),
    },
    { label: t("classes.dialog.primary"), value: format.primaryAbilities(it.primaryAbilities) },
    ...(saves.value.length ? [{ label: t("classes.dialog.saves"), value: format.savingThrows(saves.value) }] : []),
  ];
});

// i18n-dynamic: classes.proficiency.types.*
/** Proficiency rules other than the saving throws of the tiles, per way of getting them. */
const proficienciesOf = (mode: "STARTING_CLASS" | "MULTICLASS") =>
  format
    .ordered(item.value?.proficiencies ?? [])
    .filter((rule) => rule.acquisitionMode === mode)
    .filter((rule) => !(mode === "STARTING_CLASS" && rule.proficiencyType === "SAVING_THROW" && rule.selectionMode === "FIXED"))
    .map((rule) => ({ key: rule.key, type: t(`classes.proficiency.types.${rule.proficiencyType}`), text: format.proficiency(rule, nameOf) }));
const starting = computed(() => proficienciesOf("STARTING_CLASS"));
const multiclassProficiencies = computed(() => proficienciesOf("MULTICLASS"));
const equipment = computed(() => format.ordered(item.value?.startingEquipment ?? []));

const tracks = computed(() => format.ordered(item.value?.progressionTracks ?? []));
/** The class table: one row per level with its features (the subclass at its level) and the class's own columns. */
const levels = computed(() => {
  const it = item.value;
  if (!it) return [];
  return Array.from({ length: it.maximumLevel }, (_, index) => {
    const level = index + 1;
    const grants = format.ordered(it.levels.find((entry) => entry.level === level)?.featureGrants ?? []);
    return {
      level,
      bonus: bonusOf(level),
      grants,
      subclass: level === it.subclassSelectionLevel,
      values: tracks.value.map((track) => format.trackValue(track, track.values.find((entry) => entry.level === level)?.value)),
    };
  });
});

const spellcasting = computed(() => (item.value?.spellcasting && item.value.spellcasting.castingType !== "NONE" ? item.value.spellcasting : null));
/** Columns of the spell table that hold a value at any level; slot grades up to the highest used. */
const spellColumns = computed(() => {
  const rows = spellcasting.value?.levels ?? [];
  return {
    cantrips: rows.some((row) => row.cantripsKnown !== null),
    known: rows.some((row) => row.spellsKnown !== null),
    prepared: rows.some((row) => row.preparedSpells !== null),
    pact: rows.some((row) => row.pactSlots !== null),
    grades: Math.max(0, ...rows.map((row) => row.spellSlots.reduce((last, count, index) => (count > 0 ? index + 1 : last), 0))),
  };
});

// i18n-dynamic: classes.choiceTypes.*, classes.grantOperations.*
/** Choices other than the subclass (which has its own section), with what they offer. */
const choices = computed(() =>
  format
    .ordered(item.value?.choices ?? [])
    .filter((choice) => choice.choiceType !== "SUBCLASS")
    .map((choice) => ({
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
const multiclass = computed(() => {
  const it = item.value;
  return it && it.multiclass.abilityRequirements.length ? format.multiclassRequirements(it.multiclass) : null;
});
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-5 @md:grid-cols-[9rem_minmax(0,1fr)]">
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
        v-else-if="item"
        class="grid gap-6"
      >
        <div class="grid gap-5 @md:grid-cols-[9rem_minmax(0,1fr)]">
          <div class="mx-auto flex aspect-square w-36 items-center justify-center overflow-hidden rounded-card border border-line bg-parchment-sunk @md:w-full">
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
              :size="56"
              class="text-brand"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-3">
            <div class="flex flex-wrap gap-2">
              <Badge
                :tone="item.scope === 'SYSTEM' ? 'gold' : 'violet'"
                :icon="item.scope === 'SYSTEM' ? 'orig-buch' : 'aktion-bearbeiten'"
              >
                {{ t(`classes.source.${item.scope}`) }}
              </Badge>
              <Badge
                v-if="spellcasting && spellcasting.castingType !== 'NONE'"
                :tone="CASTING_TONE[spellcasting.castingType]"
                icon="ui-sparkle"
              >
                {{ format.casting(spellcasting.castingType) }}
              </Badge>
              <StatusBadge
                v-if="item.view === 'FULL' && item.status !== 'ACTIVE'"
                :status="item.status"
              />
            </div>
            <p
              v-if="item.summary"
              class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ item.summary }}
            </p>
            <p
              v-else-if="!item.descriptionHtml"
              class="border-t border-gold-soft pt-3 text-ink-2"
            >
              {{ t("classes.dialog.noDescription") }}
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
            {{ t("classes.dialog.values") }}
          </h3>
          <ul class="grid gap-2 @md:grid-cols-2 @2xl:grid-cols-4">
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
          v-if="starting.length || multiclassProficiencies.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-proficiencies`"
        >
          <h3
            :id="`${sectionId}-proficiencies`"
            class="dialog-heading"
          >
            {{ t("classes.dialog.proficiencies") }}
          </h3>
          <dl class="grid gap-x-4 gap-y-1 @md:grid-cols-[9rem_minmax(0,1fr)]">
            <template
              v-for="rule in starting"
              :key="rule.key"
            >
              <dt class="text-ink-2">
                {{ rule.type }}
              </dt>
              <dd>{{ rule.text }}</dd>
            </template>
          </dl>
          <template v-if="multiclassProficiencies.length">
            <p class="mt-2 font-semibold text-heading">
              {{ t("classes.dialog.multiclassProficiencies") }}
            </p>
            <dl class="grid gap-x-4 gap-y-1 @md:grid-cols-[9rem_minmax(0,1fr)]">
              <template
                v-for="rule in multiclassProficiencies"
                :key="rule.key"
              >
                <dt class="text-ink-2">
                  {{ rule.type }}
                </dt>
                <dd>{{ rule.text }}</dd>
              </template>
            </dl>
          </template>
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
            {{ t("classes.dialog.equipment") }}
          </h3>
          <ul class="grid gap-1">
            <li
              v-for="option in equipment"
              :key="option.code"
            >
              <span class="font-semibold">{{ option.name }}:</span>
              {{ format.equipment(option, nameOf) }}
            </li>
          </ul>
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-levels`"
        >
          <h3
            :id="`${sectionId}-levels`"
            class="dialog-heading"
          >
            {{ t("classes.dialog.levels") }}
          </h3>
          <div class="overflow-x-auto">
            <table class="table">
              <thead>
                <tr>
                  <th
                    scope="col"
                    class="w-16"
                  >
                    {{ t("classes.dialog.level") }}
                  </th>
                  <th
                    v-if="ruleset.data.value"
                    scope="col"
                    class="w-20"
                  >
                    {{ t("classes.dialog.proficiencyBonus") }}
                  </th>
                  <th scope="col">
                    {{ t("classes.dialog.features") }}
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
                  v-for="row in levels"
                  :key="row.level"
                >
                  <td class="num">
                    {{ number(row.level) }}
                  </td>
                  <td
                    v-if="ruleset.data.value"
                    class="num"
                  >
                    {{ row.bonus === undefined ? "–" : `+${number(row.bonus)}` }}
                  </td>
                  <td>
                    <span
                      v-if="!row.grants.length && !row.subclass"
                      class="text-ink-3"
                    >{{ t("classes.dialog.noFeatures") }}</span>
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
                      <li
                        v-if="row.subclass"
                        class="italic"
                      >
                        {{ t("classes.dialog.subclassChoice") }}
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
            <template v-if="spellcasting.spellcastingAbility">
              <dt class="text-ink-2">
                {{ t("classes.dialog.spellcastingAbility") }}
              </dt>
              <dd>{{ rules.ability(spellcasting.spellcastingAbility) }}</dd>
            </template>
            <template v-if="spellcasting.unlockLevel">
              <dt class="text-ink-2">
                {{ t("classes.dialog.spellcastingFrom") }}
              </dt>
              <dd>{{ number(spellcasting.unlockLevel) }}</dd>
            </template>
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
          <div
            v-if="spellcasting.levels.length"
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
                  <th
                    v-if="spellColumns.cantrips"
                    scope="col"
                  >
                    {{ t("classes.dialog.cantrips") }}
                  </th>
                  <th
                    v-if="spellColumns.known"
                    scope="col"
                  >
                    {{ t("classes.dialog.spellsKnown") }}
                  </th>
                  <th
                    v-if="spellColumns.prepared"
                    scope="col"
                  >
                    {{ t("classes.dialog.prepared") }}
                  </th>
                  <th
                    v-if="spellColumns.pact"
                    scope="col"
                  >
                    {{ t("classes.dialog.pactSlots") }}
                  </th>
                  <th
                    v-for="grade in spellColumns.grades"
                    :key="grade"
                    scope="col"
                    class="num whitespace-nowrap"
                  >
                    {{ t("classes.dialog.slotGrade", { grade: number(grade) }) }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in spellcasting.levels"
                  :key="row.level"
                >
                  <td class="num">
                    {{ number(row.level) }}
                  </td>
                  <td
                    v-if="spellColumns.cantrips"
                    class="num"
                  >
                    {{ row.cantripsKnown === null ? "–" : number(row.cantripsKnown) }}
                  </td>
                  <td
                    v-if="spellColumns.known"
                    class="num"
                  >
                    {{ row.spellsKnown === null ? "–" : number(row.spellsKnown) }}
                  </td>
                  <td
                    v-if="spellColumns.prepared"
                    class="num"
                  >
                    {{ row.preparedSpells === null ? "–" : number(row.preparedSpells) }}
                  </td>
                  <td v-if="spellColumns.pact">
                    {{ row.pactSlots === null ? "–" : t("classes.dialog.pactSlotsValue", { count: number(row.pactSlots), level: number(row.pactSlotLevel ?? 1) }) }}
                  </td>
                  <td
                    v-for="grade in spellColumns.grades"
                    :key="grade"
                    class="num"
                  >
                    {{ row.spellSlots[grade - 1] ? number(row.spellSlots[grade - 1]!) : "–" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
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
              <p class="font-semibold text-heading">
                {{ choice.title }}
              </p>
              <p
                v-if="choice.options.length"
                class="text-ink-2"
              >
                {{ choice.options.join(" · ") }}
              </p>
            </li>
          </ul>
        </section>

        <section
          v-if="multiclass"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-multiclass`"
        >
          <h3
            :id="`${sectionId}-multiclass`"
            class="dialog-heading"
          >
            {{ t("classes.dialog.multiclass") }}
          </h3>
          <p>
            <span class="text-ink-2">{{ t("classes.dialog.multiclassRequirement") }}:</span>
            {{ multiclass }}
          </p>
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-subclasses`"
        >
          <h3
            :id="`${sectionId}-subclasses`"
            class="dialog-heading"
          >
            {{ t("classes.dialog.subclasses") }}
          </h3>
          <p class="meta">
            {{ t("classes.dialog.subclassesHint", { level: number(item.subclassSelectionLevel) }) }}
          </p>
          <p
            v-if="subclassesQuery.isSuccess.value && !subclasses.length"
            class="text-ink-2"
          >
            {{ t("classes.dialog.noSubclasses") }}
          </p>
          <ul
            v-else
            class="grid gap-2"
          >
            <li
              v-for="subclass in subclasses"
              :key="subclass.id"
              class="grid gap-0.5 rounded-card border border-line px-4 py-3"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-heading text-[1.0625rem] font-bold text-heading">{{ subclass.name }}</span>
                <StatusBadge
                  v-if="subclass.view === 'FULL' && subclass.status !== 'ACTIVE'"
                  :status="subclass.status"
                />
              </div>
              <p
                v-if="subclass.summary"
                class="text-ink-2"
              >
                {{ subclass.summary }}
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

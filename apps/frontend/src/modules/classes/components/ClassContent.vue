<script setup lang="ts">
/**
 * One class to look at, in the view the viewer gets. Top: the cover picture (or the classes
 * symbol), source, kind of spellcasting, status and the short description; tiles with hit die, hit
 * points, primary ability and saving throws. Below, each under its own heading: proficiencies
 * (starting class and as another class), starting equipment, the class table (proficiency bonus,
 * features by their current name, the class's own columns), spellcasting with its table, the
 * choices, multiclassing, the subclasses and the description. Shared by the list's dialog, peeks
 * and pinned windows; character sheets will open it as well. A subclass's name opens its short
 * overview. The game master manages the campaign's own subclasses here (of global classes too):
 * add, edit, a switch "Aktiv" (deactivated ones stay in place, dimmed; nobody chooses them anew,
 * players don't see them) and delete, which only works while nothing uses or links the subclass
 * and otherwise offers to deactivate it.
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
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useErrorText, useUsageNames } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useRuleset } from "@/core/campaign/campaign";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useContentReferences, warningOf } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { archiveSubclass, purgeSubclass, restoreSubclass, type SubclassListItem } from "../api";
import { classAssets, useClassFormat } from "../format";
import { CASTING_TONE } from "../model";
import { archivedSubclassesQuery, classQuery, classSubclassesQuery } from "../queries";

const props = defineProps<{
  campaignId: string;
  classId: string;
  /**
   * Where a subclass is written (null: a new one), for those who may change subclasses; with it
   * the body manages the campaign's own subclasses of the class.
   */
  subclassEditTo?: (subclassId: string | null) => RouteLocationRaw;
}>();

const { t } = useAppI18n();
const { number } = useFormat();
const rules = useRuleLabels();
const sectionId = useId();
const format = useClassFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => classQuery(id, props.classId));
const item = computed(() => query.data.value);
const subclassesQuery = useCampaignQuery(() => props.campaignId, (id) => classSubclassesQuery(id, props.classId));
/** The game master and editors manage the campaign's own subclasses of a class that isn't archived. */
const manages = computed(() => !!props.subclassEditTo && item.value?.view === "FULL" && item.value.status !== "ARCHIVED");
const archivedQuery = useCampaignQuery(
  () => props.campaignId,
  (id) => archivedSubclassesQuery(id, props.classId),
  () => manages.value,
);
/** What the catalog gives; those who manage see deactivated own subclasses in their place too. */
const subclasses = computed<SubclassListItem[]>(() => {
  const listed = subclassesQuery.data.value?.data ?? [];
  const archived = manages.value ? (archivedQuery.data.value ?? []).filter((entry) => !listed.some((other) => other.id === entry.id)) : [];
  return [...listed, ...(archived as SubclassListItem[])].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
});
const opener = useContentOpener();
const openSubclass = (subclass: SubclassListItem) => opener.open({ id: subclass.assetId, assetType: "SUBCLASS" });
const isOwn = (subclass: SubclassListItem) => manages.value && subclass.view === "FULL" && subclass.scope === "CAMPAIGN";
const isDeactivated = (subclass: SubclassListItem) => subclass.view === "FULL" && subclass.status === "ARCHIVED";
/** Who sees a subclass: global ones every player, own ones once released (and not deactivated). */
const visibilityOf = (subclass: SubclassListItem) =>
  subclass.view === "FULL" && !isDeactivated(subclass) && (subclass.scope === "SYSTEM" || subclass.releasedToPlayers) ? "all" : "gm";

const toast = useToast();
const errorText = useErrorText();
const usageNames = useUsageNames();
const queryClient = useQueryClient();
const subclassFailure = ref("");
const subclassBusy = ref(false);
const archiveMutation = useMutation({ mutationFn: (args: Parameters<typeof archiveSubclass>) => archiveSubclass(...args) });
const restoreMutation = useMutation({ mutationFn: (args: Parameters<typeof restoreSubclass>) => restoreSubclass(...args) });
const purgeMutation = useMutation({ mutationFn: (args: Parameters<typeof purgeSubclass>) => purgeSubclass(...args) });
const refresh = () => queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "classes") });

/** The switch "Aktiv": deactivating archives the subclass (nobody chooses it anew), activating restores it. */
async function setActive(subclass: SubclassListItem, active: boolean): Promise<void> {
  if (subclass.view !== "FULL") return;
  if (blocked.value?.id === subclass.id && !active) blocked.value = null;
  subclassFailure.value = "";
  subclassBusy.value = true;
  try {
    if (active) {
      await restoreMutation.mutateAsync([props.campaignId, subclass.id, subclass.assetVersion]);
      toast.show(t("classes.subclasses.toast.activated", { name: subclass.name }));
    } else {
      await archiveMutation.mutateAsync([props.campaignId, subclass.id, subclass.assetVersion]);
      toast.show(t("classes.subclasses.toast.deactivated", { name: subclass.name }));
    }
  } catch (error) {
    subclassFailure.value = errorText(error);
  } finally {
    subclassBusy.value = false;
    await refresh();
  }
}

/** Deleting asks first; refused while something uses or links the subclass (named, with "Deaktivieren" beside). */
const toDelete = ref<SubclassListItem | null>(null);
const blocked = ref<{ id: string; names: string[] } | null>(null);
const deleteOpen = computed({
  get: () => toDelete.value !== null,
  set: (value: boolean) => {
    if (!value) toDelete.value = null;
  },
});
async function confirmDelete(): Promise<void> {
  const subclass = toDelete.value;
  if (subclass?.view !== "FULL") return;
  subclassFailure.value = "";
  subclassBusy.value = true;
  try {
    await purgeMutation.mutateAsync([props.campaignId, subclass.id, subclass.assetVersion]);
    toast.show(t("classes.subclasses.toast.deleted", { name: subclass.name }));
  } catch (error) {
    const names = usageNames(error);
    if (names.length || (error as { status?: number }).status === 409) blocked.value = { id: subclass.id, names };
    else subclassFailure.value = errorText(error);
  } finally {
    toDelete.value = null;
    subclassBusy.value = false;
    await refresh();
  }
}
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
          <div
            v-if="manages"
            class="flex justify-end"
          >
            <BaseButton
              size="sm"
              variant="ghost"
              icon="aktion-hinzufuegen"
              :to="subclassEditTo!(null)"
            >
              {{ t("classes.subclasses.add") }}
            </BaseButton>
          </div>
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
              class="grid gap-2 rounded-card border px-4 py-3"
              :class="isDeactivated(subclass) ? 'border-dashed border-line-strong bg-parchment-sunk' : 'border-line'"
            >
              <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
                <div
                  class="grid min-w-0 flex-1 gap-0.5"
                  :class="isDeactivated(subclass) && 'opacity-80'"
                >
                  <div class="flex flex-wrap items-center gap-2">
                    <h4 class="font-heading text-[1.0625rem] font-bold text-heading">
                      <ReferenceName
                        :name="subclass.name"
                        :open="() => openSubclass(subclass)"
                      />
                    </h4>
                    <template v-if="subclass.view === 'FULL'">
                      <Badge
                        v-if="isDeactivated(subclass)"
                        tone="sand"
                      >
                        {{ t("classes.subclasses.deactivated") }}
                      </Badge>
                      <StatusBadge
                        v-else-if="subclass.status !== 'ACTIVE'"
                        :status="subclass.status"
                      />
                      <VisibilityLabel
                        :value="visibilityOf(subclass)"
                        short
                        :size="16"
                        class="text-[0.8125rem] text-ink-2"
                      />
                    </template>
                  </div>
                  <p
                    v-if="subclass.summary"
                    class="text-ink-2"
                  >
                    {{ subclass.summary }}
                  </p>
                </div>
                <div
                  v-if="isOwn(subclass)"
                  class="flex items-center gap-1"
                >
                  <ToggleSwitch
                    :model-value="!isDeactivated(subclass)"
                    :label="t('classes.subclasses.active')"
                    :aria-label="t('classes.subclasses.activeOf', { name: subclass.name })"
                    :disabled="subclassBusy"
                    @update:model-value="setActive(subclass, $event)"
                  />
                  <!-- Deactivated subclasses can't change; the place stays so the switches line up. -->
                  <span
                    v-if="isDeactivated(subclass)"
                    class="inline-block size-9"
                    aria-hidden="true"
                  />
                  <IconButton
                    v-else
                    icon="aktion-bearbeiten"
                    size="sm"
                    :label="t('classes.subclasses.edit', { name: subclass.name })"
                    :to="subclassEditTo!(subclass.id)"
                  />
                  <IconButton
                    icon="aktion-loeschen"
                    size="sm"
                    :label="t('classes.subclasses.delete', { name: subclass.name })"
                    :disabled="subclassBusy"
                    @click="blocked = null; toDelete = subclass"
                  />
                </div>
              </div>
              <div
                v-if="blocked?.id === subclass.id"
                role="alert"
                class="grid gap-2 rounded-control bg-danger-soft px-4 py-3 text-ink"
              >
                <p>
                  {{
                    blocked.names.length
                      ? t("classes.subclasses.blocked", { name: subclass.name, names: blocked.names.join(", ") })
                      : t("classes.subclasses.blockedUnnamed", { name: subclass.name })
                  }}
                </p>
                <div class="flex flex-wrap gap-2">
                  <BaseButton
                    v-if="!isDeactivated(subclass)"
                    size="sm"
                    variant="primary"
                    :disabled="subclassBusy"
                    @click="setActive(subclass, false)"
                  >
                    {{ t("classes.subclasses.deactivate") }}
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
            </li>
          </ul>
          <InfoNote
            v-if="subclassFailure"
            tone="danger"
            announce
          >
            {{ subclassFailure }}
          </InfoNote>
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

  <ModalDialog
    v-model="deleteOpen"
    :title="t('classes.subclasses.deleteTitle', { name: toDelete?.name ?? '' })"
    :busy="subclassBusy"
  >
    <p>{{ t("classes.subclasses.deleteText") }}</p>
    <template #footer>
      <BaseButton
        :disabled="subclassBusy"
        @click="toDelete = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        icon="aktion-loeschen"
        :loading="subclassBusy"
        @click="confirmDelete"
      >
        {{ t("classes.subclasses.deleteConfirm") }}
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

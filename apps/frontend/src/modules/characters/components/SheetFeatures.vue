<script setup lang="ts">
/**
 * The sheet's tab "Fähigkeiten": the choices still open (each leading into the wizard), what the
 * character uses and what always applies (`sheetFeatures`), proficiencies, senses and defenses. Stored answers that no longer fit are named as such.
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";
import { featuresOfAssetsQuery } from "@/modules/features/queries";

import type { FullCharacter } from "../api";
import { useChoiceText } from "../choiceText";
import { sheetFeatures } from "../sheetFeatures";
import SheetFeatureRow from "./SheetFeatureRow.vue";
import SheetHeading from "./SheetHeading.vue";

const props = defineProps<{ character: FullCharacter; chooseTo: RouteLocationRaw | null }>();
const { t } = useAppI18n();
const { list } = useFormat();
const rules = useRuleLabels();
const distance = useDistance();
const { campaignId } = useCurrentCampaign();

const computedPart = computed(() => props.character.computed);
const sheet = computed(() => computedPart.value.sheet);
const open = computed(() => props.character.choices.filter((choice) => choice.open));

const ids = computed(() => [
  ...computedPart.value.features.flatMap((feature) => [feature.featureAssetId, feature.sourceAssetId]),
  ...props.character.choices.map((choice) => choice.sourceAssetId),
  ...[...sheet.value.proficiencies.armor, ...sheet.value.proficiencies.weapons, ...sheet.value.proficiencies.tools].flatMap((entry) =>
    entry.assetId ? [entry.assetId] : [],
  ),
]);
const references = useContentReferences(() => campaignId.value ?? null, ids);
const choiceText = useChoiceText(() => campaignId.value ?? null, () => []);

const listed = useCampaignQuery(
  () => (computedPart.value.features.length ? (campaignId.value ?? null) : null),
  (id) => featuresOfAssetsQuery(id, computedPart.value.features.map((feature) => feature.featureAssetId)),
);
const groups = computed(() => {
  const { active, passive } = sheetFeatures(props.character, listed.data.value ?? []);
  return [
    { key: "active", icon: "ui-sparkle" as const, title: t("characters.sheet.activeFeatures"), rows: active },
    { key: "passive", icon: "ui-shield" as const, title: t("characters.sheet.passiveFeatures"), rows: passive },
  ].filter((group) => group.rows.length > 0);
});

type Ref = { code: string | null; assetId: string | null };
const refName = (entry: Ref, label: (code: string) => string) => (entry.assetId ? references.nameOf(entry.assetId) : entry.code ? label(entry.code) : "");
const proficiencyLines = computed(() =>
  [
    { key: "armor", values: sheet.value.proficiencies.armor.map((entry) => refName(entry, rules.armor)) },
    { key: "weapons", values: sheet.value.proficiencies.weapons.map((entry) => refName(entry, rules.weapon)) },
    { key: "tools", values: sheet.value.proficiencies.tools.map((entry) => refName(entry, (code) => code)) },
    { key: "languages", values: sheet.value.proficiencies.languages.map(rules.language) },
    { key: "senses", values: sheet.value.senses.map((sense) => `${rules.sense(sense.sense)} ${distance.format(sense.range)}`) },
    { key: "resistances", values: sheet.value.defenses.resistances.map(rules.damageType) },
    { key: "immunities", values: sheet.value.defenses.immunities.map(rules.damageType) },
    { key: "vulnerabilities", values: sheet.value.defenses.vulnerabilities.map(rules.damageType) },
    { key: "conditionImmunities", values: sheet.value.defenses.conditionImmunities.map(rules.condition) },
  ].filter((line) => line.values.length > 0),
);
</script>

<template>
  <div class="@container flex flex-col gap-6">
    <section
      v-if="open.length"
      class="card-sunk flex flex-col gap-3 p-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold">
          {{ t("characters.sheet.openChoices", open.length, { count: open.length }) }}
        </h3>
        <BaseButton
          v-if="chooseTo"
          :to="chooseTo"
          icon="ui-check"
        >
          {{ t("characters.sheet.choose") }}
        </BaseButton>
      </div>
      <ul class="flex flex-col gap-1">
        <li
          v-for="choice in open"
          :key="choice.id"
          class="flex flex-wrap items-baseline gap-x-2"
        >
          <span>{{ choiceText.title(choice) }}</span>
          <span class="meta">{{ choiceText.context(choice, references.nameOf(choice.sourceAssetId)) }}</span>
        </li>
      </ul>
    </section>

    <InfoNote
      v-if="computedPart.issues.length"
      tone="warn"
    >
      {{ t("characters.sheet.issues", computedPart.issues.length, { count: computedPart.issues.length }) }}
    </InfoNote>

    <Skeleton
      v-if="listed.isLoading.value"
      shape="text"
      :lines="6"
    />
    <template v-else>
      <section
        v-for="group in groups"
        :key="group.key"
      >
        <SheetHeading
          :icon="group.icon"
          :title="group.title"
        />
        <ul class="mt-3 grid gap-2.5">
          <SheetFeatureRow
            v-for="row in group.rows"
            :key="row.key"
            :campaign-id="campaignId ?? ''"
            :row="row"
            :active="group.key === 'active'"
            :name="references.nameOf(row.assetId)"
            :source-name="references.nameOf(row.sourceAssetId)"
          />
        </ul>
      </section>
    </template>
    <p
      v-if="!groups.length"
      class="text-ink-3"
    >
      {{ t("characters.sheet.noFeatures") }}
    </p>

    <section v-if="proficiencyLines.length">
      <SheetHeading
        icon="nav-regelwerk"
        :title="t('characters.sheet.proficienciesTitle')"
      />
      <dl class="card mt-3 grid p-4 gap-x-6 gap-y-2 @xl:grid-cols-[auto_1fr]">
        <template
          v-for="line in proficiencyLines"
          :key="line.key"
        >
          <!-- i18n-dynamic: characters.sheet.lines.* -->
          <dt class="text-ink-2">
            {{ t(`characters.sheet.lines.${line.key}` as never) }}
          </dt>
          <dd>{{ list(line.values) }}</dd>
        </template>
      </dl>
    </section>
  </div>
</template>

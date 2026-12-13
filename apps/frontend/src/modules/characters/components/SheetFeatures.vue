<script setup lang="ts">
/**
 * What the character can: the choices still open (each leading into the wizard), the features of
 * species, background, classes and feats by current name (opening their view), proficiencies,
 * senses, defenses and spellcasting. Stored answers that no longer fit are named as such.
 */
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useContentReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";

import type { FullCharacter } from "../api";
import { useChoiceText } from "../choiceText";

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

const SOURCE_ORDER = ["SPECIES", "BACKGROUND", "CLASS", "SUBCLASS", "FEAT"] as const;
const groups = computed(() =>
  SOURCE_ORDER.flatMap((source) => {
    const bySource = new Map<string, typeof computedPart.value.features>();
    for (const feature of computedPart.value.features.filter((entry) => entry.source === source && entry.status === "APPLIED")) {
      bySource.set(feature.sourceAssetId, [...(bySource.get(feature.sourceAssetId) ?? []), feature]);
    }
    return [...bySource].map(([sourceAssetId, features]) => ({ source, sourceAssetId, features: [...features].sort((a, b) => (a.level ?? 0) - (b.level ?? 0)) }));
  }),
);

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

    <section
      v-for="group in groups"
      :key="`${group.source}-${group.sourceAssetId}`"
    >
      <h3 class="mb-2 flex items-baseline gap-2 font-semibold">
        {{ references.nameOf(group.sourceAssetId) }}
        <!-- i18n-dynamic: characters.choices.sources.* -->
        <span class="meta font-normal">{{ t(`characters.choices.sources.${group.source}` as never) }}</span>
      </h3>
      <ul class="flex flex-col">
        <li
          v-for="feature in group.features"
          :key="`${feature.grantKey}-${feature.featureAssetId}`"
          class="flex items-center justify-between gap-2 border-b border-line py-1.5"
        >
          <button
            v-if="references.openerOf(feature.featureAssetId)"
            type="button"
            class="name-link text-left hover:underline"
            @click="references.openerOf(feature.featureAssetId)!()"
          >
            {{ references.nameOf(feature.featureAssetId) }}
          </button>
          <span v-else>{{ references.nameOf(feature.featureAssetId) }}</span>
          <Badge
            v-if="feature.level"
            tone="neutral"
          >
            {{ t("characters.choices.level", { level: feature.level }) }}
          </Badge>
        </li>
      </ul>
    </section>
    <p
      v-if="!groups.length"
      class="text-ink-3"
    >
      {{ t("characters.sheet.noFeatures") }}
    </p>

    <section v-if="proficiencyLines.length">
      <h3 class="mb-2 font-semibold">
        {{ t("characters.sheet.proficienciesTitle") }}
      </h3>
      <dl class="grid gap-x-6 gap-y-2 @xl:grid-cols-[auto_1fr]">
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

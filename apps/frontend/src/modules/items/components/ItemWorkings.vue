<script setup lang="ts">
/**
 * What an item does, for the item dialog: its effects as short sentences with when they work, the
 * features it grants and the spells it casts by their current names (a warning where one can't be
 * followed any longer), the recharge of its charges and a sentient item's mind. The player view
 * gets the same parts without hidden features and spells (the API leaves them out).
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import { useContentReferences, warningOf } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";
import { useDistance } from "@/modules/campaign-settings/distance";
import ReferenceName from "@/components/content/ReferenceName.vue";

import type { FullItem } from "../api";
import { useItemFormat } from "../format";
import { type EffectRow, partsOf } from "../itemParts";

type Parts = Pick<FullItem, "effects" | "featureGrants" | "spells" | "recharge" | "sentience">;
const props = defineProps<{ campaignId: string; item: Parts; headingClass: string; headingId: string }>();

const { t } = useAppI18n();
const distance = useDistance();
const { number } = useFormat();
const format = useItemFormat();
const statLabel = useRuleLabels().stat;
const parts = computed(() => partsOf(props.item as FullItem));

const signed = (value: string) => {
  const amount = Number(value);
  return `${amount > 0 ? "+" : ""}${number(amount)}`;
};
const roll = (row: EffectRow) =>
  [row.diceCount && row.diceFaces ? format.dice(Number(row.diceCount), Number(row.diceFaces)) : "", row.amount ? number(Number(row.amount)) : ""]
    .filter(Boolean)
    .join(" + ");

// i18n-dynamic: common.rules.advantageModes.*, common.rules.grantTypes.*, common.rules.conditions.*, common.rules.senses.*, common.rules.movementModes.*, common.rules.damageTypes.*, items.parts.activations.*, items.parts.timings.*, features.grants.operations.*
/** One effect as a short sentence. */
function describe(row: EffectRow): string {
  if (row.kept) return row.kept.label ?? t("items.dialog.effectKept");
  switch (row.type) {
    case "MODIFIER":
      return `${statLabel(row.stat)} ${signed(row.amount)}`;
    case "BASE_VALUE":
      return t("items.dialog.effectBaseValue", { stat: statLabel(row.stat), value: number(Number(row.amount)) });
    case "ADVANTAGE":
      return t("items.dialog.effectAdvantage", { mode: t(`common.rules.advantageModes.${row.mode}`), on: statLabel(row.stat) });
    case "GRANT": {
      const what = t(`common.rules.grantTypes.${row.grantType}`);
      const value =
        row.grantType === "SENSE"
          ? `${t(`common.rules.senses.${row.grantValue}` as never)} ${distance.format(Number(row.senseRange))}`
          : row.grantType === "CONDITION_IMMUNITY"
            ? t(`common.rules.conditions.${row.grantValue}` as never)
            : ["RESISTANCE", "IMMUNITY", "VULNERABILITY"].includes(row.grantType)
              ? t(`common.rules.damageTypes.${row.grantValue}` as never)
              : row.grantValue;
      return `${what}: ${value}`;
    }
    case "HEAL":
      return t("items.dialog.effectHeal", { roll: roll(row) });
    case "DAMAGE":
      return t("items.dialog.effectDamage", { roll: roll(row), type: row.damageType ? t(`common.rules.damageTypes.${row.damageType}` as never) : "" });
    case "MOVEMENT":
      return `${t(`common.rules.movementModes.${row.movementMode}` as never)}: ${distance.format(Number(row.amount))}`;
    case "INFORMATION":
      return row.message;
  }
}

const referenceIds = computed(() => [
  ...props.item.featureGrants.flatMap((grant) => [grant.featureAssetId, ...(grant.targetFeatureAssetId ? [grant.targetFeatureAssetId] : [])]),
  ...props.item.spells.map((spell) => spell.spellAssetId),
]);
const references = useContentReferences(() => props.campaignId, referenceIds);
const { nameOf } = references;

const recharge = computed(() => {
  const value = props.item.recharge;
  if (!value) return "";
  const regain =
    value.regain.type === "ALL"
      ? t("items.dialog.regainAll")
      : value.regain.type === "DICE"
        ? t("items.dialog.regainCount", {
            count: [format.dice(value.regain.count, value.regain.faces), value.regain.bonus ? number(value.regain.bonus) : ""].filter(Boolean).join(" + "),
          })
        : t("items.dialog.regainCount", { count: number(value.regain.amount) });
  return `${t(`items.parts.timings.${value.timing}`)}: ${regain}`;
});

const spellDetail = (spell: Parts["spells"][number]) =>
  [
    spell.castAtLevel !== null ? t("items.dialog.spellLevel", { level: spell.castAtLevel }) : "",
    spell.saveDc !== null ? t("items.dialog.spellDc", { dc: spell.saveDc }) : "",
    spell.attackBonus !== null ? t("items.dialog.spellAttack", { bonus: signed(String(spell.attackBonus)) }) : "",
    spell.chargeCost > 0 ? t("items.dialog.chargeCost", spell.chargeCost, { count: spell.chargeCost }) : "",
  ]
    .filter(Boolean)
    .join(" · ");

const SCORES = [
  ["intelligence", "int"],
  ["wisdom", "wis"],
  ["charisma", "cha"],
] as const satisfies readonly (readonly [string, (typeof ABILITIES)[number]])[];
const shown = computed(
  () => props.item.effects.length || props.item.featureGrants.length || props.item.spells.length || props.item.recharge || props.item.sentience,
);
</script>

<template>
  <section
    v-if="shown"
    class="grid gap-3"
    :aria-labelledby="headingId"
  >
    <h3
      :id="headingId"
      :class="headingClass"
    >
      {{ t("items.dialog.effects") }}
    </h3>
    <ul
      v-if="parts.effects.length"
      class="grid gap-1.5"
    >
      <li
        v-for="row in parts.effects"
        :key="row.key"
        class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-1.5"
      >
        <span>
          <span
            v-if="row.label && !row.kept"
            class="font-semibold text-heading"
          >{{ row.label }}: </span>
          {{ describe(row) }}
        </span>
        <span class="flex flex-wrap gap-1.5">
          <Badge tone="outline">{{ t(`items.parts.activations.${row.activation}`) }}</Badge>
          <Badge
            v-if="row.activation === 'ON_USE' && Number(row.chargeCost) > 0"
            tone="violet"
          >{{ t("items.dialog.chargeCost", Number(row.chargeCost), { count: Number(row.chargeCost) }) }}</Badge>
        </span>
      </li>
    </ul>
    <div
      v-if="item.featureGrants.length"
      class="grid gap-1.5"
    >
      <p class="eyebrow">
        {{ t("items.parts.features") }}
      </p>
      <ul class="grid gap-1.5">
        <li
          v-for="grant in item.featureGrants"
          :key="grant.key"
          class="flex flex-col gap-1 border-b border-line py-1.5"
        >
          <span class="flex flex-wrap items-baseline justify-between gap-x-4">
            <span>
              <ReferenceName
                class="font-semibold text-heading"
                :name="nameOf(grant.featureAssetId)"
                :open="references.openerOf(grant.featureAssetId)"
              />
              <span
                v-if="grant.targetFeatureAssetId"
                class="text-ink-2"
              > · {{ t(`features.grants.operations.${grant.operation}`) }}: {{ nameOf(grant.targetFeatureAssetId) }}</span>
            </span>
            <Badge tone="outline">{{ t(`items.parts.activations.${grant.activation}`) }}</Badge>
          </span>
          <UnavailableNote
            v-if="warningOf(references.get(grant.featureAssetId))"
            :reason="warningOf(references.get(grant.featureAssetId))!"
          />
        </li>
      </ul>
    </div>
    <div
      v-if="item.spells.length"
      class="grid gap-1.5"
    >
      <p class="eyebrow">
        {{ t("items.parts.spells") }}
      </p>
      <ul class="grid gap-1.5">
        <li
          v-for="spell in item.spells"
          :key="spell.key"
          class="flex flex-col gap-1 border-b border-line py-1.5"
        >
          <span class="flex flex-wrap items-baseline justify-between gap-x-4">
            <span>
              <ReferenceName
                class="font-semibold text-heading"
                :name="nameOf(spell.spellAssetId)"
                :open="references.openerOf(spell.spellAssetId)"
              />
              <span
                v-if="spellDetail(spell)"
                class="text-ink-2"
              > · {{ spellDetail(spell) }}</span>
            </span>
            <Badge tone="outline">{{ t(`items.parts.activations.${spell.activation}`) }}</Badge>
          </span>
          <UnavailableNote
            v-if="warningOf(references.get(spell.spellAssetId))"
            :reason="warningOf(references.get(spell.spellAssetId))!"
          />
        </li>
      </ul>
    </div>
    <p v-if="item.recharge">
      <span class="font-semibold text-heading">{{ t("items.parts.recharge") }}:</span> {{ recharge }}<template v-if="item.recharge.note">
        · {{ item.recharge.note }}
      </template>
    </p>
    <div
      v-if="item.sentience"
      class="card-sunk grid gap-2 px-4 py-3"
    >
      <p class="eyebrow">
        {{ t("items.parts.sentience") }}
      </p>
      <ul class="flex flex-wrap gap-2">
        <li
          v-for="[score, ability] in SCORES"
          :key="score"
        >
          <Badge tone="outline">
            {{ t(`common.rules.abilities.${ability}`) }} {{ number(item.sentience[score]) }}
          </Badge>
        </li>
      </ul>
      <dl class="grid gap-1">
        <div
          v-for="field in (['alignment', 'communication', 'senses', 'personality', 'purpose', 'conflict'] as const)"
          v-show="item.sentience[field]"
          :key="field"
        >
          <dt class="inline font-semibold text-heading">
            {{ t(field === "senses" ? "items.parts.sensesField" : `items.parts.${field}`) }}:
          </dt>
          <dd class="inline">
            {{ item.sentience[field] }}
          </dd>
        </div>
      </dl>
    </div>
  </section>
</template>

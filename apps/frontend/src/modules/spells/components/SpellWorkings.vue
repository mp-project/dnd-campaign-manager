<script setup lang="ts">
/**
 * What a spell does, for the spell dialog: its effects as short sentences (whom they hit, how a
 * target resists, the roll with what it grows by), the choices made when casting and the scaling
 * values no effect shows already. Players get the same (the API leaves out choice options they may
 * not see).
 */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";

import type { FullSpell } from "../api";
import { type EffectRow, partsOf, type StepRow, type TrackRow } from "../spellParts";

type Parts = Pick<FullSpell, "level" | "targets" | "effects" | "choices" | "scalingTracks">;
const props = defineProps<{ spell: Parts; headingId: string }>();

const { t } = useAppI18n();
const { number } = useFormat();
const rules = useRuleLabels();
const parts = computed(() => partsOf(props.spell as FullSpell));

// i18n-dynamic: spells.targetTypes.*, spells.editor.resolutions.*, spells.dialog.onSave.*, spells.editor.distanceUnits.*
const targetName = (key: string) => {
  const index = props.spell.targets.findIndex((target) => target.key === key);
  const target = props.spell.targets[index];
  return target ? (target.description ?? t(`spells.targetTypes.${target.targetType}`)) : "";
};
const effectName = (key: string) => t("spells.editor.effectN", { n: parts.value.effects.findIndex((row) => row.key === key) + 1 });

const distance = useDistance();
const stepValue = (track: TrackRow, step: StepRow) => {
  switch (track.valueType) {
    case "DIE":
      return rules.dice(Number(step.count), Number(step.faces));
    case "DISTANCE":
      return step.unit === "ft" ? distance.format(Number(step.distance)) : `${number(Number(step.distance))} ${t(`spells.editor.distanceUnits.${step.unit}`)}`;
    case "TEXT":
      return step.text;
    default:
      return number(Number(step.number));
  }
};
/** The steps of a track: the first value, then from which level which value applies. */
const stepsOf = (track: TrackRow) => {
  const [first, ...rest] = track.steps;
  if (!first) return "";
  const levelKey = track.scaleBy === "SLOT_LEVEL" ? "spells.dialog.fromSlot" : "spells.dialog.fromLevel";
  return [stepValue(track, first), ...rest.map((step) => t(levelKey, { level: step.minimumLevel, value: stepValue(track, step) }))].join(" · ");
};
const trackOf = (key: string) => parts.value.scalingTracks.find((track) => track.key === key);

const roll = (row: EffectRow) => {
  const track = row.diceSource === "TRACK" ? trackOf(row.diceTrack) : undefined;
  const dice = track
    ? (track.steps[0] ? stepValue(track, track.steps[0]) : "")
    : row.diceCount && row.diceFaces
      ? rules.dice(Number(row.diceCount), Number(row.diceFaces))
      : "";
  return [dice, row.amount ? number(Number(row.amount)) : "", row.addModifier ? t("spells.dialog.modifier") : ""].filter(Boolean).join(" + ");
};
/** How the roll grows: per slot level above, or along a track. */
const growth = (row: EffectRow) => {
  if (row.diceSource === "TRACK") {
    const track = trackOf(row.diceTrack);
    return track && track.steps.length > 1 ? stepsOf(track) : "";
  }
  return props.spell.level > 0 && row.perSlot && row.diceFaces
    ? t("spells.dialog.perSlot", { dice: rules.dice(Number(row.perSlot), Number(row.diceFaces)), level: props.spell.level })
    : "";
};

/** One effect as a short sentence. */
function describe(row: EffectRow): string {
  if (row.kept) return t("spells.dialog.effectKept");
  switch (row.type) {
    case "DAMAGE":
      return t("spells.dialog.effectDamage", { roll: roll(row), type: rules.damageType(row.damageType) });
    case "HEAL":
      return t("spells.dialog.effectHeal", { roll: roll(row) });
    case "GRANT": {
      const value =
        row.grantType === "SENSE"
          ? `${rules.sense(row.grantValue)} ${distance.format(Number(row.senseRange))}`
          : row.grantType === "CONDITION" || row.grantType === "CONDITION_IMMUNITY"
            ? rules.condition(row.grantValue)
            : ["RESISTANCE", "IMMUNITY", "VULNERABILITY"].includes(row.grantType)
              ? rules.damageType(row.grantValue)
              : row.grantValue;
      return `${rules.grantType(row.grantType)}: ${value}`;
    }
    case "MODIFIER": {
      const amount = Number(row.amount);
      return `${rules.stat(row.stat)} ${amount > 0 ? "+" : ""}${number(amount)}`;
    }
    case "BASE_VALUE":
      return t("spells.dialog.effectBaseValue", { stat: rules.stat(row.stat), value: number(Number(row.amount)) });
    case "ADVANTAGE":
      return t("spells.dialog.effectAdvantage", { mode: rules.advantageMode(row.mode), on: rules.stat(row.stat) });
    case "MOVEMENT":
      return `${rules.movementMode(row.movementMode)}: ${distance.format(Number(row.amount))}`;
    case "INFORMATION":
      return row.message;
  }
}

/** Whom the effect hits and how it is resisted. */
function detailOf(row: EffectRow): string {
  const resolution = row.kept?.resolution ?? row.resolution;
  const target = row.kept?.targetKey ?? (row.targetKey || null);
  const dependsOn = row.kept?.dependsOnEffectKeys ?? row.dependsOn;
  return [
    target ? targetName(target) : "",
    resolution === "SAVING_THROW"
      ? t("spells.dialog.save", {
          ability: rules.ability(row.kept?.saveAbility ?? row.saveAbility),
          outcome: t(`spells.dialog.onSave.${row.kept?.onSave ?? row.onSave}`),
        })
      : resolution === "AUTOMATIC"
        ? ""
        : t(`spells.editor.resolutions.${resolution}`),
    dependsOn.length ? t("spells.dialog.after", { effects: dependsOn.map(effectName).join(", ") }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

const choiceCount = (min: number, max: number) =>
  min === max ? t("spells.dialog.choose", { count: min }) : t("spells.dialog.chooseRange", { min, max });
/** Tracks no effect shows already (an effect names its dice track with the steps). */
const otherTracks = computed(() =>
  parts.value.scalingTracks.filter((track) => !parts.value.effects.some((row) => !row.kept && row.diceSource === "TRACK" && row.diceTrack === track.key)),
);
const shown = computed(() => props.spell.effects.length || props.spell.choices.length || otherTracks.value.length);
</script>

<template>
  <section
    v-if="shown"
    class="grid gap-3"
    :aria-labelledby="headingId"
  >
    <h3
      :id="headingId"
      class="dialog-heading"
    >
      {{ t("spells.dialog.effects") }}
    </h3>
    <ol
      v-if="parts.effects.length"
      class="grid gap-1.5"
    >
      <li
        v-for="row in parts.effects"
        :key="row.key"
        class="border-b border-line py-1.5"
      >
        <span class="font-semibold">{{ describe(row) }}</span>
        <span
          v-if="!row.kept && growth(row)"
          class="meta block"
        >{{ growth(row) }}</span>
        <span
          v-if="detailOf(row)"
          class="meta block"
        >{{ detailOf(row) }}</span>
      </li>
    </ol>
    <dl
      v-if="spell.choices.length"
      class="grid gap-1.5"
    >
      <div
        v-for="choice in spell.choices"
        :key="choice.key"
        class="flex items-baseline justify-between gap-4 border-b border-line py-1.5"
      >
        <dt class="text-ink-2">
          {{ choice.label }}
          <span class="meta block">{{ choiceCount(choice.minimumSelections, choice.maximumSelections) }}</span>
        </dt>
        <dd class="text-right font-semibold">
          {{ choice.options.length ? choice.options.map((option) => option.label).join(", ") : t("spells.dialog.chooseContent") }}
        </dd>
      </div>
    </dl>
    <dl
      v-if="otherTracks.length"
      class="grid gap-1.5"
    >
      <div
        v-for="track in otherTracks"
        :key="track.key"
        class="flex items-baseline justify-between gap-4 border-b border-line py-1.5"
      >
        <dt class="text-ink-2">
          {{ track.key }}
        </dt>
        <dd class="text-right font-semibold">
          {{ stepsOf(track) }}
        </dd>
      </div>
    </dl>
  </section>
</template>

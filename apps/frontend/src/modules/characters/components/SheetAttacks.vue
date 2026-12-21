<script setup lang="ts">
/** The attacks of the equipped weapons: to hit, damage with the versatile dice, range. */
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";

import type { FullCharacter, SheetAttack } from "../api";
import { signed } from "../build";
import SheetHeading from "./SheetHeading.vue";

const props = defineProps<{ character: FullCharacter }>();
const { t } = useAppI18n();
const rules = useRuleLabels();
const distance = useDistance();
const attacks = computed(() => props.character.computed.attacks);

/** Damage as the rules write it: dice plus bonus and the damage type ("1W8 + 3 Hieb"); versatile two-handed behind it. */
function damageText(attack: SheetAttack): string {
  const { dice, fixed, bonus, damageType } = attack.damage;
  const base = dice ? rules.dice(dice.count, dice.faces) : fixed !== null ? String(fixed) : null;
  if (!base) return "–";
  const withBonus = bonus ? `${base} ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)}` : base;
  const typed = damageType ? `${withBonus} ${rules.damageType(damageType)}` : withBonus;
  if (!attack.versatileDiceFaces || !dice) return typed;
  return t("characters.attacks.versatile", { damage: typed, dice: rules.dice(dice.count, attack.versatileDiceFaces) });
}
</script>

<template>
  <section
    v-if="attacks.length"
    class="card p-4 shadow-soft"
  >
    <SheetHeading
      icon="ui-swords"
      :title="t('characters.attacks.title')"
    />
    <ul class="flex flex-col divide-y divide-line">
      <li
        v-for="attack in attacks"
        :key="attack.instanceId"
        class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2"
      >
        <span class="font-semibold">{{ attack.name ?? t("characters.inventory.unknownItem") }}</span>
        <span class="rounded-full bg-navy-900 px-3 py-0.5 font-semibold text-gold-light tabular-nums">
          {{ attack.attackBonus === null ? "–" : t("characters.attacks.toHit", { bonus: signed(attack.attackBonus) }) }}
        </span>
        <span class="col-span-2 flex flex-wrap gap-x-3 text-[0.9375rem] text-ink-2">
          <span class="tabular-nums">{{ damageText(attack) }}</span>
          <span v-if="attack.range">{{ t("characters.attacks.range", { normal: distance.format(attack.range.normal), long: distance.format(attack.range.long) }) }}</span>
          <span v-if="attack.proficient === false">{{ t("characters.attacks.notProficient") }}</span>
        </span>
      </li>
    </ul>
  </section>
</template>

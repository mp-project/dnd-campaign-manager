<script setup lang="ts">
/**
 * The wizard's step "Zauber": per casting class the cantrips and the spells it keeps (known spells,
 * or the spellbook) from the class's list, up to the level its table casts and as many as it knows.
 * Classes preparing from their whole list keep none here; they prepare on the sheet. The server
 * checks the same on saving; this only offers what fits.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import TextInput from "@/components/base/TextInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { foldText } from "@/core/search/settledTerm";
import type { SpellListItem } from "@/modules/spells/api";

import type { CharacterCasting } from "../api";
import type { Build } from "../build";
import { withClassSpells } from "../build";
import { classSpellsQuery } from "../queries";

const props = defineProps<{ campaignId: string; casting: CharacterCasting; build: Build }>();
const emit = defineEmits<{ change: [build: Build] }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const term = ref("");

const row = computed(() => props.build.classes.find((entry) => entry.key === props.casting.classKey) ?? null);
const names = useReferences(() => props.campaignId, () => [props.casting.sourceAssetId]);
const className = computed(() => {
  const state = names.get(props.casting.sourceAssetId);
  return state?.available ? state.name : t("common.reference.unknown");
});

const list = useQuery(
  computed(() => ({
    ...classSpellsQuery(props.campaignId, props.casting.spellListId ?? "", Math.max(0, props.casting.maxSpellLevel)),
    enabled: !!props.casting.spellListId,
  })),
);
const matches = (spell: SpellListItem) => !term.value.trim() || foldText(spell.name).includes(foldText(term.value.trim()));
const cantrips = computed(() => (list.data.value ?? []).filter((spell) => spell.level === 0 && matches(spell)));
const leveled = computed(() => {
  const byLevel = new Map<number, SpellListItem[]>();
  for (const spell of list.data.value ?? []) {
    if (spell.level === 0 || !matches(spell)) continue;
    byLevel.set(spell.level, [...(byLevel.get(spell.level) ?? []), spell]);
  }
  return [...byLevel.entries()].sort(([a], [b]) => a - b);
});

const keepsSpells = computed(() => props.casting.preparationMode === "KNOWN" || props.casting.preparationMode === "SPELLBOOK");
const chosen = (field: "cantrips" | "spells") => row.value?.[field] ?? [];
const limitOf = (field: "cantrips" | "spells") =>
  field === "cantrips" ? (props.casting.cantripsKnown ?? 0) : props.casting.preparationMode === "KNOWN" ? props.casting.spellsKnown : null;
const full = (field: "cantrips" | "spells") => {
  const limit = limitOf(field);
  return limit !== null && chosen(field).length >= limit;
};

function toggle(field: "cantrips" | "spells", spellAssetId: string, on: boolean): void {
  const ids = chosen(field).filter((id) => id !== spellAssetId);
  emit("change", withClassSpells(props.build, props.casting.classKey, field, on ? [...ids, spellAssetId] : ids));
}

const countText = (field: "cantrips" | "spells") => {
  const limit = limitOf(field);
  return limit === null
    ? t("characters.spells.count", { count: chosen(field).length })
    : t("characters.spells.countOf", { count: chosen(field).length, max: limit });
};
const marks = (spell: SpellListItem) =>
  [spell.requiresConcentration ? t("characters.spells.concentrationShort") : null, spell.isRitual ? t("characters.spells.ritualShort") : null]
    .filter(Boolean)
    .join(" ");
</script>

<template>
  <section class="flex flex-col gap-4">
    <header>
      <h3 class="text-[1.125rem] font-semibold">
        {{ className }}
      </h3>
      <p class="text-ink-2">
        {{
          t("characters.spells.castingLine", {
            ability: casting.spellcastingAbility ? rules.ability(casting.spellcastingAbility) : "–",
            level: casting.maxSpellLevel,
          })
        }}
      </p>
    </header>

    <InfoNote v-if="!casting.spellListId">
      {{ t("characters.spells.noList") }}
    </InfoNote>
    <template v-else>
      <TextInput
        v-model="term"
        type="search"
        :aria-label="t('characters.spells.search')"
        :placeholder="t('characters.spells.search')"
      />

      <div
        v-if="(casting.cantripsKnown ?? 0) > 0 || chosen('cantrips').length"
        class="flex flex-col gap-2"
      >
        <h4 class="flex items-baseline justify-between font-semibold">
          {{ t("characters.spells.cantrips") }}
          <span class="text-ink-2 text-[0.875rem] font-normal">{{ countText("cantrips") }}</span>
        </h4>
        <ul class="grid gap-1 @md:grid-cols-2">
          <li
            v-for="spell in cantrips"
            :key="spell.assetId"
          >
            <CheckBox
              :model-value="chosen('cantrips').includes(spell.assetId)"
              :label="spell.name"
              :description="t(`spells.schools.${spell.school}` as never)"
              :disabled="full('cantrips') && !chosen('cantrips').includes(spell.assetId)"
              @update:model-value="toggle('cantrips', spell.assetId, $event)"
            />
          </li>
        </ul>
      </div>

      <InfoNote v-if="!keepsSpells">
        {{ t("characters.spells.preparesOnSheet") }}
      </InfoNote>
      <div
        v-else
        class="flex flex-col gap-3"
      >
        <h4 class="flex items-baseline justify-between font-semibold">
          {{ casting.preparationMode === "SPELLBOOK" ? t("characters.spells.spellbook") : t("characters.spells.known") }}
          <span class="text-ink-2 text-[0.875rem] font-normal">{{ countText("spells") }}</span>
        </h4>
        <p
          v-if="casting.preparationMode === 'SPELLBOOK'"
          class="text-ink-2 text-[0.875rem]"
        >
          {{ t("characters.spells.spellbookHint") }}
        </p>
        <div
          v-for="[level, spells] in leveled"
          :key="level"
          class="flex flex-col gap-1"
        >
          <p class="text-ink-2 text-[0.875rem]">
            {{ t("characters.state.slotLevel", { level }) }}
          </p>
          <ul class="grid gap-1 @md:grid-cols-2">
            <li
              v-for="spell in spells"
              :key="spell.assetId"
            >
              <CheckBox
                :model-value="chosen('spells').includes(spell.assetId)"
                :label="spell.name"
                :description="[t(`spells.schools.${spell.school}` as never), marks(spell)].filter(Boolean).join(' · ')"
                :disabled="full('spells') && !chosen('spells').includes(spell.assetId)"
                @update:model-value="toggle('spells', spell.assetId, $event)"
              />
            </li>
          </ul>
        </div>
        <p
          v-if="!leveled.length && !list.isPending.value"
          class="text-ink-2"
        >
          {{ t("characters.spells.noneUpToLevel") }}
        </p>
      </div>
    </template>
  </section>
</template>

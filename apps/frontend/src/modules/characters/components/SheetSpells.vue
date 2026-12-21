<script setup lang="ts">
/**
 * The sheet's tab "Zauber": per casting class its ability, save DC, attack bonus and how many
 * spells it prepares, then its spells by level. Spellbook spells and the whole list of a class that
 * prepares from it carry a switch "vorbereitet"; known, cantrips and granted spells are always
 * ready. Whoever may edit gets to the class's spell list, with a note while picks are missing. "Wirken" opens the cast dialog; a name opens the spell. Slots are on the Werte tab and in
 * the cast dialog.
 */
import { useQueries } from "@tanstack/vue-query";
import { computed, ref, toRef } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useContentOpener } from "@/core/content/contentOpener";
import { useReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";

import type { CharacterCasting, FullCharacter } from "../api";
import { classSpellsQuery } from "../queries";
import { castable, missingSpells, otherSpells, preparedOf, type SheetSpell, spellsOfCasting } from "../spellBook";
import type { useCharacterState } from "../stateEditing";
import { useCharacterPortraits } from "../portraits";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";
import CastSpellDialog from "./CastSpellDialog.vue";
import SheetHeading from "./SheetHeading.vue";

const props = defineProps<{ campaignId: string; character: FullCharacter; editing: ReturnType<typeof useCharacterState>; chooseTo: RouteLocationRaw | null }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const toast = useToast();
const opener = useContentOpener();
const canChange = computed(() => props.editing.canChange.value);

const castings = computed(() => props.character.computed.spellcasting);
const names = useReferences(
  () => props.campaignId,
  () => castings.value.map((casting) => casting.sourceAssetId),
);
/** Spells the character's items let it cast (charges are used in the inventory). */
const itemSpells = computed(() => props.character.computed.itemSpells);
const spellNames = useReferences(
  () => props.campaignId,
  () => itemSpells.value.map((spell) => spell.spellAssetId),
);
const spellNameOf = (id: string) => {
  const state = spellNames.get(id);
  return state?.available ? state.name : t("common.reference.unknown");
};
const itemNameOf = (instanceId: string) => {
  const entry = props.character.inventory.find((row) => row.id === instanceId);
  return entry?.customName ?? entry?.name ?? t("characters.inventory.unknownItem");
};

const nameOf = (casting: CharacterCasting) => {
  const state = names.get(casting.sourceAssetId);
  return state?.available ? state.name : t("common.reference.unknown");
};

// Classes preparing from their whole list need the list's spells.
const wholeList = computed(() => castings.value.filter((casting) => casting.preparationMode === "PREPARED" && casting.spellListId));
const lists = useQueries({
  queries: computed(() =>
    wholeList.value.map((casting) => classSpellsQuery(props.campaignId, casting.spellListId ?? "", casting.maxSpellLevel)),
  ),
});
const listOf = (casting: CharacterCasting) => {
  const index = wholeList.value.findIndex((entry) => entry.classKey === casting.classKey);
  return index < 0 ? null : (lists.value[index]?.data ?? null);
};

const groups = computed(() =>
  castings.value.map((casting) => {
    const spells = spellsOfCasting(props.character, casting, listOf(casting));
    const levels = [...new Set(spells.map((spell) => spell.level))].sort((a, b) => a - b);
    return {
      casting,
      missing: missingSpells(props.character, casting),
      /** Whole-list casters without cantrips keep no spells of their own. */
      choosable: casting.preparationMode !== "PREPARED" || !!casting.cantripsKnown,
      prepared: preparedOf(props.character, casting.classKey).size,
      levels: levels.map((level) => ({ level, spells: spells.filter((spell) => spell.level === level) })),
    };
  }),
);
const others = computed(() => otherSpells(props.character));
const coverOf = useCharacterPortraits(
  toRef(props, "campaignId"),
  computed(() => [...groups.value.flatMap((group) => group.levels.flatMap((level) => level.spells)), ...others.value].map((spell) => spell.spellAssetId)),
);

const casting = ref<{ spell: SheetSpell; casting: CharacterCasting | null } | null>(null);

async function prepare(classKey: string, spell: SheetSpell, prepared: boolean): Promise<void> {
  try {
    await props.editing.send({ action: "PREPARE_SPELL", classKey, spellAssetId: spell.spellAssetId, prepared });
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
  }
}

const levelLabel = (level: number) => (level === 0 ? t("characters.spells.cantrips") : t("characters.state.slotLevel", { level }));
const originLabel = (spell: SheetSpell) =>
  spell.origin === "GRANTED" ? t("characters.spells.granted") : spell.origin === "KNOWN" ? t("characters.spells.knownShort") : null;
const preparationLine = (entry: (typeof groups.value)[number]) =>
  entry.casting.preparationMode === "KNOWN"
    ? t("characters.spells.knowsSpells")
    : entry.casting.preparedSpells === null
      ? t("characters.spells.preparedCount", { count: entry.prepared })
      : t("characters.spells.preparedOf", { count: entry.prepared, max: entry.casting.preparedSpells });
</script>

<template>
  <div class="flex flex-col gap-6">
    <EmptyState
      v-if="!castings.length && !others.length"
      icon="nav-zauber"
      :text="t('characters.spells.none')"
    />

    <section
      v-for="entry in groups"
      :key="entry.casting.classKey"
      class="flex flex-col gap-4"
    >
      <header class="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-2">
        <h2 class="text-[1.25rem] font-semibold">
          {{ nameOf(entry.casting) }}
        </h2>
        <p class="flex flex-wrap gap-2">
          <Badge tone="neutral">
            {{ entry.casting.spellcastingAbility ? rules.ability(entry.casting.spellcastingAbility) : "–" }}
          </Badge>
          <Badge tone="gold">
            {{ t("characters.spells.saveDc", { value: entry.casting.saveDc ?? "–" }) }}
          </Badge>
          <Badge tone="gold">
            {{ t("characters.spells.attack", { value: entry.casting.attackBonus === null ? "–" : `${entry.casting.attackBonus >= 0 ? "+" : ""}${entry.casting.attackBonus}` }) }}
          </Badge>
          <Badge tone="info">
            {{ preparationLine(entry) }}
          </Badge>
        </p>
      </header>

      <InfoNote v-if="entry.missing.cantrips || entry.missing.spells || entry.missing.spellbook">
        {{
          [
            entry.missing.cantrips ? t("characters.spells.missingCantrips", entry.missing.cantrips, { count: entry.missing.cantrips }) : null,
            entry.missing.spells ? t("characters.spells.missingSpells", entry.missing.spells, { count: entry.missing.spells }) : null,
            entry.missing.spellbook ? t("characters.spells.emptySpellbook") : null,
          ].filter(Boolean).join(" ")
        }}
      </InfoNote>
      <BaseButton
        v-if="chooseTo && entry.choosable"
        :to="chooseTo"
        icon="nav-zauber"
        class="self-start"
        data-track="characters.spells.choose"
      >
        {{ t("characters.spells.choose") }}
      </BaseButton>

      <p
        v-if="!entry.levels.length"
        class="text-ink-2"
      >
        {{ t("characters.spells.noneChosen") }}
      </p>
      <div
        v-for="group in entry.levels"
        :key="group.level"
        class="flex flex-col gap-1"
      >
        <SheetHeading
          :icon="group.level === 0 ? 'ui-sparkle' : 'nav-zauber'"
          :title="levelLabel(group.level)"
        />
        <ul class="mt-1 grid gap-2">
          <li
            v-for="spell in group.spells"
            :key="spell.spellAssetId"
            class="card flex flex-wrap items-center gap-3 px-3 py-2 motion-safe:transition-shadow hover:shadow-soft"
            :class="!castable(spell) ? 'text-ink-2' : ''"
          >
            <ContentPicture
              :campaign-id="campaignId"
              :cover="coverOf(spell.spellAssetId)"
              :size="44"
              icon="nav-zauber"
            />
            <CheckBox
              v-if="!spell.alwaysReady && spell.level > 0"
              :model-value="spell.prepared"
              :disabled="!canChange || editing.busy.value"
              :aria-label="t('characters.spells.preparedToggle', { name: spell.name })"
              @update:model-value="prepare(entry.casting.classKey, spell, $event)"
            />
            <button
              type="button"
              class="min-w-0 flex-1 text-left font-medium underline-offset-2 hover:underline"
              @click="opener.open({ id: spell.spellAssetId, assetType: 'SPELL' })"
            >
              {{ spell.name }}
            </button>
            <span class="flex flex-wrap gap-1">
              <Badge
                v-if="spell.concentration"
                tone="neutral"
              >{{ t("characters.spells.concentrationShort") }}</Badge>
              <Badge
                v-if="spell.ritual"
                tone="neutral"
              >{{ t("characters.spells.ritualShort") }}</Badge>
              <Badge
                v-if="originLabel(spell)"
                tone="info"
              >{{ originLabel(spell) }}</Badge>
              <Badge
                v-if="character.state.concentration?.spellAssetId === spell.spellAssetId"
                tone="warn"
              >{{ t("characters.spells.concentrating") }}</Badge>
            </span>
            <BaseButton
              v-if="canChange && castable(spell)"
              size="sm"
              icon="ui-sparkle"
              :disabled="editing.busy.value"
              @click="casting = { spell, casting: entry.casting }"
            >
              {{ t("characters.spells.castAction") }}
            </BaseButton>
          </li>
        </ul>
      </div>
    </section>

    <section
      v-if="others.length"
      class="flex flex-col gap-2"
    >
      <h2 class="border-b border-line pb-2 text-[1.25rem] font-semibold">
        {{ t("characters.spells.otherSpells") }}
      </h2>
      <ul class="grid gap-2">
        <li
          v-for="spell in others"
          :key="spell.spellAssetId"
          class="card flex flex-wrap items-center gap-3 px-3 py-2 motion-safe:transition-shadow hover:shadow-soft"
        >
          <ContentPicture
            :campaign-id="campaignId"
            :cover="coverOf(spell.spellAssetId)"
            :size="44"
            icon="nav-zauber"
          />
          <button
            type="button"
            class="min-w-0 flex-1 text-left font-medium underline-offset-2 hover:underline"
            @click="opener.open({ id: spell.spellAssetId, assetType: 'SPELL' })"
          >
            {{ spell.name }}
          </button>
          <span class="text-ink-2 text-[0.875rem]">{{ levelLabel(spell.level) }}</span>
          <BaseButton
            v-if="canChange"
            size="sm"
            icon="ui-sparkle"
            :disabled="editing.busy.value"
            @click="casting = { spell, casting: castings[0] ?? null }"
          >
            {{ t("characters.spells.castAction") }}
          </BaseButton>
        </li>
      </ul>
    </section>

    <section
      v-if="itemSpells.length"
      class="flex flex-col gap-2"
    >
      <h2 class="border-b border-line pb-2 text-[1.25rem] font-semibold">
        {{ t("characters.spells.fromItems") }}
      </h2>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="spell in itemSpells"
          :key="`${spell.instanceId}:${spell.spellAssetId}`"
          class="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
          :class="!spell.available && 'opacity-60'"
        >
          <button
            type="button"
            class="min-w-0 flex-1 text-left font-medium underline-offset-2 hover:underline"
            @click="opener.open({ id: spell.spellAssetId, assetType: 'SPELL' })"
          >
            {{ spellNameOf(spell.spellAssetId) }}
          </button>
          <span class="text-ink-2 text-[0.875rem]">{{ itemNameOf(spell.instanceId) }}</span>
          <span
            v-if="spell.chargeCost"
            class="text-ink-2 text-[0.875rem]"
          >{{ t("characters.spells.chargeCost", spell.chargeCost, { count: spell.chargeCost }) }}</span>
          <span
            v-if="spell.saveDc !== null"
            class="text-ink-2 text-[0.875rem]"
          >{{ t("characters.spells.saveDcOf", { dc: spell.saveDc }) }}</span>
          <span
            v-if="!spell.available"
            class="text-ink-2 text-[0.875rem]"
          >{{ t("characters.spells.notAvailable") }}</span>
        </li>
      </ul>
    </section>

    <CastSpellDialog
      v-if="casting"
      :campaign-id="campaignId"
      :character="character"
      :spell="casting.spell"
      :casting="casting.casting"
      :editing="editing"
      @close="casting = null"
    />
  </div>
</template>

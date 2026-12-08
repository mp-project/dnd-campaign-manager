<script setup lang="ts" generic="F extends SectionForm">
/**
 * The spellcasting of a class or subclass: none, full, half, third (subclasses) or pact magic; the ability, from which level, how
 * spells are prepared, the spell list, rituals and the share of the class level counted for spell
 * slots of several classes; then the spell table from the first level on, with the columns the
 * class uses (cantrips, known or prepared spells, slots up to a grade, or pact slots).
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";
import { numberOf } from "@/core/ui/formRows";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { blankSpellLevelRow, type CastingForm, PREPARATION_MODES, RITUAL_MODES, ROUNDING_MODES, SLOT_GRADES, type SectionForm } from "../classParts";
import { CASTING_TYPES } from "../model";

const form = defineModel<F>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: Partial<Record<string, string>>;
  partErrors: Record<string, string>;
  /** The first level the content has (a subclass: the level it is chosen at). */
  firstLevel?: number;
  /** The kinds offered besides none; a class: full, half, pact; a subclass third casters too. */
  kinds?: readonly Exclude<CastingForm["castingType"], "NONE">[];
}>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const edition = useCampaignEdition();
const error = (path: string) => props.partErrors[path] ?? "";
const casting = computed(() => form.value.casting);
// i18n-dynamic: classes.casting.*, classes.editor.preparationModes.*, classes.ritualModes.*, classes.editor.roundingModes.*
const typeOptions = computed(() =>
  [...(props.kinds ?? CASTING_TYPES.filter((type) => type !== "NONE")), "NONE" as const].map((value) => ({ value, label: t(`classes.casting.${value}`) })),
);
const abilityOptions = ABILITIES.map((value) => ({ value, label: rules.ability(value) }));
const preparationOptions = PREPARATION_MODES.map((value) => ({ value, label: t(`classes.editor.preparationModes.${value}`) }));
const ritualOptions = [{ value: "", label: t("classes.editor.noRituals") }, ...RITUAL_MODES.filter((mode) => mode !== "NONE").map((value) => ({ value, label: t(`classes.ritualModes.${value}`) }))];
const roundingOptions = ROUNDING_MODES.map((value) => ({ value, label: t(`classes.editor.roundingModes.${value}`) }));
const gradeOptions = [0, ...SLOT_GRADES].map((value) => ({ value: String(value), label: value ? t("classes.dialog.slotGrade", { grade: value }) : t("classes.editor.noSlots") }));

const levels = computed(() => {
  const maximum = Math.min(20, Math.max(1, Math.trunc(numberOf(form.value.maximumLevel) ?? 20) || 20));
  const unlock = Math.max(1, Math.trunc(numberOf(casting.value.unlockLevel) ?? 1) || 1);
  return Array.from({ length: maximum }, (_, index) => index + 1).filter((level) => level >= unlock);
});
const pact = computed(() => casting.value.castingType === "PACT");
const grades = computed(() => (pact.value ? [] : SLOT_GRADES.slice(0, casting.value.slotGrades)));

/** The row of a level, created when first typed into. */
function row(level: number) {
  return casting.value.levels[level] ?? blankSpellLevelRow();
}
function set(level: number, change: (entry: ReturnType<typeof blankSpellLevelRow>) => void): void {
  const entry = { ...row(level), slots: [...row(level).slots] };
  change(entry);
  casting.value.levels = { ...casting.value.levels, [level]: entry };
}

/** Another kind: full casters count fully, half casters half (rounded up from 2024), third casters a third, pact magic not at all. */
function changeType(type: CastingForm["castingType"]): void {
  const it = casting.value;
  if (type === it.castingType) return;
  const before = it.castingType;
  it.castingType = type;
  if (type === "NONE") return;
  if (!it.ability) it.ability = "int";
  if (before === "NONE") it.unlockLevel = String(props.firstLevel ?? 1);
  if (type === "FULL") Object.assign(it, { numerator: "1", denominator: "1", rounding: "DOWN" });
  if (type === "HALF") Object.assign(it, { numerator: "1", denominator: "2", rounding: Number(edition.value ?? 0) >= 2024 ? "UP" : "DOWN" });
  if (type === "THIRD") Object.assign(it, { numerator: "1", denominator: "3", rounding: "DOWN" });
  if (type === "PACT") Object.assign(it, { numerator: "", denominator: "", rounding: "", slotGrades: 0 });
  else if (before === "PACT" || before === "NONE") it.slotGrades = type === "HALF" ? 5 : type === "THIRD" ? 4 : 9;
}
const cell = (level: number, field: string) => `casting.levels.${level}.${field}`;
</script>

<template>
  <div class="flex flex-col gap-5">
    <FormField
      :label="t('classes.editor.castingType')"
      name="castingType"
    >
      <SegmentedControl
        :model-value="casting.castingType"
        :options="typeOptions"
        :label="t('classes.editor.castingType')"
        @update:model-value="changeType($event as CastingForm['castingType'])"
      />
    </FormField>
    <p
      v-if="casting.castingType === 'NONE'"
      class="text-ink-2"
    >
      {{ t("classes.editor.noCasting") }}
    </p>
    <template v-else>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('classes.dialog.spellcastingAbility')"
          required
          :error="error('casting.ability')"
        >
          <SelectInput
            :id="f.id"
            v-model="casting.ability"
            :options="abilityOptions"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('classes.editor.unlockLevel')"
          required
          :error="error('casting.unlockLevel')"
        >
          <TextInput
            :id="f.id"
            v-model="casting.unlockLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('classes.dialog.preparation')"
        >
          <SelectInput
            :id="f.id"
            v-model="casting.preparationMode"
            :options="preparationOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('classes.dialog.ritual')"
        >
          <SelectInput
            :id="f.id"
            v-model="casting.ritualMode"
            :options="ritualOptions"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('classes.dialog.spellList')"
        :hint="t('classes.editor.spellListHint')"
      >
        <ContentReferenceInput
          :id="f.id"
          v-model="casting.spellListAssetId"
          :campaign-id="campaignId"
          :types="['SPELL_LIST']"
          icon="nav-zauber"
        />
      </FormField>
      <fieldset
        v-if="!pact"
        class="flex flex-col gap-2"
      >
        <legend class="text-sm font-semibold text-ink">
          {{ t("classes.editor.multiclassShare") }}
        </legend>
        <p class="meta">
          {{ t("classes.editor.multiclassShareHint") }}
        </p>
        <p
          v-if="error('casting.numerator')"
          class="text-danger"
        >
          {{ error("casting.numerator") }}
        </p>
        <div class="flex flex-wrap items-start gap-4">
          <FormField
            v-slot="f"
            :label="t('classes.editor.numerator')"
            :error="error('casting.numerator') ? ' ' : ''"
            class="w-28"
          >
            <TextInput
              :id="f.id"
              v-model="casting.numerator"
              inputmode="numeric"
              :invalid="f.invalid"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('classes.editor.denominator')"
            :error="error('casting.denominator')"
            class="w-28"
          >
            <TextInput
              :id="f.id"
              v-model="casting.denominator"
              inputmode="numeric"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('classes.editor.rounding')"
            :error="error('casting.rounding')"
            class="min-w-40 flex-1"
          >
            <SelectInput
              :id="f.id"
              v-model="casting.rounding"
              :options="roundingOptions"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
      </fieldset>

      <h3 class="eyebrow mt-2">
        {{ t("classes.editor.spellTable") }}
      </h3>
      <div class="flex flex-wrap items-end gap-x-6 gap-y-2">
        <CheckBox
          v-model="casting.showCantrips"
          :label="t('classes.dialog.cantrips')"
        />
        <CheckBox
          v-model="casting.showKnown"
          :label="t('classes.dialog.spellsKnown')"
        />
        <CheckBox
          v-model="casting.showPrepared"
          :label="t('classes.dialog.prepared')"
        />
        <FormField
          v-if="!pact"
          v-slot="f"
          :label="t('classes.editor.slotGrades')"
          class="w-40"
        >
          <SelectInput
            :id="f.id"
            :model-value="String(casting.slotGrades)"
            :options="gradeOptions"
            @update:model-value="casting.slotGrades = Number($event ?? 0)"
          />
        </FormField>
      </div>
      <p
        v-if="Object.keys(partErrors).some((path) => path.startsWith('casting.levels.'))"
        class="text-danger"
      >
        {{ errors.casting }}
      </p>
      <div class="overflow-x-auto">
        <table class="table w-full">
          <thead>
            <tr>
              <th scope="col">
                {{ t("classes.dialog.level") }}
              </th>
              <th
                v-if="casting.showCantrips"
                scope="col"
              >
                {{ t("classes.dialog.cantrips") }}
              </th>
              <th
                v-if="casting.showKnown"
                scope="col"
              >
                {{ t("classes.dialog.spellsKnown") }}
              </th>
              <th
                v-if="casting.showPrepared"
                scope="col"
              >
                {{ t("classes.dialog.prepared") }}
              </th>
              <template v-if="pact">
                <th scope="col">
                  {{ t("classes.dialog.pactSlots") }}
                </th>
                <th scope="col">
                  {{ t("classes.editor.pactSlotLevel") }}
                </th>
              </template>
              <th
                v-for="grade in grades"
                :key="grade"
                scope="col"
                class="whitespace-nowrap"
              >
                {{ t("classes.dialog.slotGrade", { grade }) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="level in levels"
              :key="level"
            >
              <th
                scope="row"
                class="num"
              >
                {{ level }}
              </th>
              <td v-if="casting.showCantrips">
                <TextInput
                  :model-value="row(level).cantrips"
                  inputmode="numeric"
                  class="min-w-14"
                  :aria-label="`${t('classes.dialog.cantrips')}, ${t('classes.dialog.level')} ${level}`"
                  :invalid="!!error(cell(level, 'cantrips'))"
                  @update:model-value="set(level, (entry) => (entry.cantrips = String($event ?? '')))"
                />
              </td>
              <td v-if="casting.showKnown">
                <TextInput
                  :model-value="row(level).known"
                  inputmode="numeric"
                  class="min-w-14"
                  :aria-label="`${t('classes.dialog.spellsKnown')}, ${t('classes.dialog.level')} ${level}`"
                  :invalid="!!error(cell(level, 'known'))"
                  @update:model-value="set(level, (entry) => (entry.known = String($event ?? '')))"
                />
              </td>
              <td v-if="casting.showPrepared">
                <TextInput
                  :model-value="row(level).prepared"
                  inputmode="numeric"
                  class="min-w-14"
                  :aria-label="`${t('classes.dialog.prepared')}, ${t('classes.dialog.level')} ${level}`"
                  :invalid="!!error(cell(level, 'prepared'))"
                  @update:model-value="set(level, (entry) => (entry.prepared = String($event ?? '')))"
                />
              </td>
              <template v-if="pact">
                <td>
                  <TextInput
                    :model-value="row(level).pactSlots"
                    inputmode="numeric"
                    class="min-w-14"
                    :aria-label="`${t('classes.dialog.pactSlots')}, ${t('classes.dialog.level')} ${level}`"
                    :invalid="!!error(cell(level, 'pactSlots'))"
                    @update:model-value="set(level, (entry) => (entry.pactSlots = String($event ?? '')))"
                  />
                </td>
                <td>
                  <TextInput
                    :model-value="row(level).pactSlotLevel"
                    inputmode="numeric"
                    class="min-w-14"
                    :aria-label="`${t('classes.editor.pactSlotLevel')}, ${t('classes.dialog.level')} ${level}`"
                    :invalid="!!error(cell(level, 'pactSlotLevel'))"
                    @update:model-value="set(level, (entry) => (entry.pactSlotLevel = String($event ?? '')))"
                  />
                </td>
              </template>
              <td
                v-for="grade in grades"
                :key="grade"
              >
                <TextInput
                  :model-value="row(level).slots[grade - 1] ?? ''"
                  inputmode="numeric"
                  class="min-w-12"
                  :aria-label="`${t('classes.dialog.slotGrade', { grade })}, ${t('classes.dialog.level')} ${level}`"
                  :invalid="!!error(cell(level, `slots.${grade - 1}`))"
                  @update:model-value="set(level, (entry) => (entry.slots[grade - 1] = String($event ?? '')))"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

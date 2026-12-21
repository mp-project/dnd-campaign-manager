<script setup lang="ts">
/**
 * The plain fields of a spell, one part per section of the editor: `basics` (name, summary, level,
 * school, status, release, ritual), `casting` (casting time with the trigger of a reaction, range,
 * duration with concentration) and `text` (description, higher levels, own sections). Fields that
 * no longer apply are hidden; the form empties them on saving (`spellEditing.ts`).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import LibraryRulesetsField from "@/modules/campaigns/components/LibraryRulesetsField.vue";

import { useSpellFormat } from "../format";
import { SPELL_LEVELS, SPELL_SCHOOL_ICON, SPELL_SCHOOLS } from "../model";
import {
  blankSection,
  CASTING_TIME_TYPES,
  DURATION_TYPES,
  DURATION_UNITS,
  RANGE_TYPES,
  RANGE_UNITS,
  type SpellErrors,
  type SpellForm,
  timedCastingOf,
} from "../spellEditing";

const form = defineModel<SpellForm>("form", { required: true });
const props = defineProps<{
  errors: SpellErrors;
  /** Errors at the fields of the sections' rows, by path (`sections.0.title`). */
  partErrors: Record<string, string>;
  part: "basics" | "casting" | "text";
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const format = useSpellFormat();
// i18n-dynamic: spells.schools.*, spells.editor.castingTimes.*, spells.ranges.*, spells.editor.rangeUnits.*, spells.durations.*, spells.editor.durationUnits.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));

const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const levelOptions = computed(() => SPELL_LEVELS.map((level) => ({ value: String(level), label: format.level(level) })));
const cantrip = computed(() => form.value.level === "0");
const partError = (path: string) => props.partErrors[path] ?? "";

function moveSection(index: number, by: -1 | 1): void {
  const rows = [...form.value.sections];
  const [row] = rows.splice(index, 1);
  rows.splice(index + by, 0, row!);
  form.value.sections = rows;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- Basics -->
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('spells.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('spells.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('spells.editor.summary')"
        name="summary"
        :hint="t('spells.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('spells.editor.level')"
          name="level"
          :error="errors.level"
        >
          <SelectInput
            :id="f.id"
            v-model="form.level"
            :options="levelOptions"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('spells.editor.school')"
          name="school"
        >
          <SelectInput
            :id="f.id"
            v-model="form.school"
            :options="options(SPELL_SCHOOLS, 'spells.schools')"
            :icon="SPELL_SCHOOL_ICON[form.school]"
          />
        </FormField>
      </div>
      <FormField
        :label="t('spells.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('spells.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('spells.editor.status')"
        />
      </FormField>
      <LibraryRulesetsField v-model="form.rulesetIds" />
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('spells.editor.release')"
        :description="t('spells.editor.releaseHint')"
      />
      <ToggleSwitch
        v-model="form.isRitual"
        :disabled="cantrip"
        :label="t('spells.editor.ritual')"
        :description="cantrip ? t('spells.editor.ritualCantrip') : t('spells.editor.ritualHint')"
      />
    </template>

    <!-- Casting -->
    <template v-else-if="part === 'casting'">
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('spells.editor.castingTime')"
          name="castingTimeType"
        >
          <SelectInput
            :id="f.id"
            v-model="form.castingTimeType"
            :options="options(CASTING_TIME_TYPES, 'spells.editor.castingTimes')"
            icon="ui-hourglass"
          />
        </FormField>
        <FormField
          v-if="timedCastingOf(form)"
          v-slot="f"
          :label="t('spells.editor.castingTimeAmount')"
          name="castingTimeAmount"
          required
          :error="errors.castingTimeAmount"
        >
          <TextInput
            :id="f.id"
            v-model="form.castingTimeAmount"
            inputmode="numeric"
            :suffix="t(`spells.editor.castingTimes.${form.castingTimeType}`)"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-if="form.castingTimeType === 'REACTION'"
        v-slot="f"
        :label="t('spells.editor.trigger')"
        name="castingTrigger"
        required
        :hint="t('spells.editor.triggerHint')"
        :error="errors.castingTrigger"
      >
        <TextInput
          :id="f.id"
          v-model="form.castingTrigger"
          :placeholder="t('spells.editor.triggerPlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>

      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('spells.editor.range')"
          name="rangeType"
        >
          <SelectInput
            :id="f.id"
            v-model="form.rangeType"
            :options="options(RANGE_TYPES, 'spells.ranges')"
            icon="ui-crosshair"
          />
        </FormField>
      </div>
      <div
        v-if="form.rangeType === 'DISTANCE'"
        class="grid gap-4 md:grid-cols-2"
      >
        <FormField
          v-slot="f"
          :label="t('spells.editor.rangeDistance')"
          name="rangeDistance"
          required
          :error="errors.rangeDistance"
        >
          <TextInput
            :id="f.id"
            v-model="form.rangeDistance"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('spells.editor.unit')"
          name="rangeUnit"
        >
          <SelectInput
            :id="f.id"
            v-model="form.rangeUnit"
            :options="options(RANGE_UNITS, 'spells.editor.rangeUnits')"
          />
        </FormField>
      </div>

      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('spells.editor.duration')"
          name="durationType"
        >
          <SelectInput
            :id="f.id"
            v-model="form.durationType"
            :options="options(DURATION_TYPES, 'spells.durations')"
            icon="ui-clock"
          />
        </FormField>
      </div>
      <div
        v-if="form.durationType === 'TIMED'"
        class="grid gap-4 md:grid-cols-2"
      >
        <FormField
          v-slot="f"
          :label="t('spells.editor.durationAmount')"
          name="durationAmount"
          required
          :error="errors.durationAmount"
        >
          <TextInput
            :id="f.id"
            v-model="form.durationAmount"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('spells.editor.unit')"
          name="durationUnit"
        >
          <SelectInput
            :id="f.id"
            v-model="form.durationUnit"
            :options="options(DURATION_UNITS, 'spells.editor.durationUnits')"
          />
        </FormField>
      </div>
      <ToggleSwitch
        v-model="form.requiresConcentration"
        :disabled="form.durationType === 'INSTANTANEOUS'"
        :label="t('spells.concentration')"
        :description="form.durationType === 'INSTANTANEOUS' ? t('spells.editor.concentrationInstant') : t('spells.editor.concentrationHint')"
      />
    </template>

    <!-- Texts -->
    <template v-else>
      <FormField
        v-slot="f"
        :label="t('spells.editor.description')"
        name="description"
        :hint="t('spells.editor.descriptionHint')"
        :error="errors.description"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
          :invalid="f.invalid"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="cantrip ? t('spells.dialog.cantripUpgrade') : t('spells.dialog.higherLevels')"
        name="higherLevelDescription"
        :hint="cantrip ? t('spells.editor.cantripUpgradeHint') : t('spells.editor.higherLevelsHint')"
        :error="errors.higherLevelDescription"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.higherLevelDescription"
          :invalid="f.invalid"
        />
      </FormField>

      <section
        class="flex flex-col gap-3"
        :aria-label="t('spells.editor.sections')"
      >
        <h3 class="editor-subheading">
          {{ t("spells.editor.sections") }}
        </h3>
        <p class="meta">
          {{ t("spells.editor.sectionsHint") }}
        </p>
        <p
          v-if="errors.sections && !Object.keys(partErrors).some((path) => path.startsWith('sections.'))"
          class="text-danger"
        >
          {{ errors.sections }}
        </p>
        <fieldset
          v-for="(row, index) in form.sections"
          :key="row.key"
          class="card-sunk flex flex-col gap-3 p-4"
        >
          <legend class="sr-only">
            {{ t("spells.editor.sectionN", { n: index + 1 }) }}
          </legend>
          <div class="flex items-start gap-2">
            <FormField
              v-slot="f"
              :label="t('spells.editor.sectionTitle')"
              required
              :error="partError(`sections.${index}.title`)"
              class="min-w-0 flex-1"
            >
              <TextInput
                :id="f.id"
                v-model="row.title"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <div class="mt-7 flex gap-1">
              <IconButton
                icon="ui-chevron-up"
                size="sm"
                :disabled="index === 0"
                :label="t('spells.editor.moveUp', { n: index + 1 })"
                @click="moveSection(index, -1)"
              />
              <IconButton
                icon="ui-chevron-down"
                size="sm"
                :disabled="index === form.sections.length - 1"
                :label="t('spells.editor.moveDown', { n: index + 1 })"
                @click="moveSection(index, 1)"
              />
              <IconButton
                icon="aktion-loeschen"
                size="sm"
                :label="t('spells.editor.removeSection', { n: index + 1 })"
                @click="form.sections.splice(index, 1)"
              />
            </div>
          </div>
          <FormField
            v-slot="f"
            :label="t('spells.editor.sectionContent')"
            :error="partError(`sections.${index}.content`)"
          >
            <RichTextEditor
              :id="f.id"
              v-model="row.content"
              :invalid="f.invalid"
            />
          </FormField>
        </fieldset>
        <div>
          <BaseButton
            icon="aktion-hinzufuegen"
            @click="form.sections.push(blankSection(form.sections))"
          >
            {{ t("spells.editor.addSection") }}
          </BaseButton>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.editor-subheading {
  font-family: var(--font-heading);
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>

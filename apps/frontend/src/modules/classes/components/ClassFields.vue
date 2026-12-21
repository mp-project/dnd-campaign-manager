<script setup lang="ts">
/**
 * The plain fields of a class, one part per section of the editor: `basics` (name, summary,
 * status, release, hit die and hit points, levels, the subclass level, primary abilities) and
 * `text` (description).
 */
import { computed } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES } from "@/core/rules/vocabulary";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";
import LibraryRulesetsField from "@/modules/campaigns/components/LibraryRulesetsField.vue";

import type { ClassErrors, ClassForm } from "../classEditing";
import { useClassFormat } from "../format";
import { HIT_DICE } from "../model";

const form = defineModel<ClassForm>("form", { required: true });
defineProps<{ errors: ClassErrors; part: "basics" | "text" }>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
const rules = useRuleLabels();
const format = useClassFormat();
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const dieOptions = HIT_DICE.map((value) => ({ value, label: format.hitDie(value) }));
const modeOptions = computed(() => [
  { value: "ALL" as const, label: t("classes.editor.primaryAll") },
  { value: "ANY" as const, label: t("classes.editor.primaryAny") },
]);

function toggleAbility(ability: (typeof ABILITIES)[number], on: boolean): void {
  form.value.primaryAbilities = on ? [...form.value.primaryAbilities, ability] : form.value.primaryAbilities.filter((entry) => entry !== ability);
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('classes.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('classes.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('classes.editor.summary')"
        name="summary"
        :hint="t('classes.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <FormField
        :label="t('classes.editor.status')"
        name="status"
        :hint="inLibrary() ? t('campaigns.library.statusHint') : t('classes.editor.statusHint')"
      >
        <SegmentedControl
          v-model="form.status"
          :options="statusOptions"
          :label="t('classes.editor.status')"
        />
      </FormField>
      <LibraryRulesetsField v-model="form.rulesetIds" />
      <ToggleSwitch
        v-if="!inLibrary()"
        v-model="form.releasedToPlayers"
        :label="t('classes.editor.release')"
        :description="t('classes.editor.releaseHint')"
      />

      <h3 class="eyebrow mt-2">
        {{ t("classes.editor.hitPoints") }}
      </h3>
      <FormField
        :label="t('classes.dialog.hitDie')"
        name="hitDie"
      >
        <SegmentedControl
          v-model="form.hitDie"
          :options="dieOptions"
          :label="t('classes.dialog.hitDie')"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('classes.editor.firstLevelHitPoints')"
          name="firstLevelHitPoints"
          :hint="t('classes.editor.firstLevelHitPointsHint')"
          required
          :error="errors.firstLevelHitPoints"
        >
          <TextInput
            :id="f.id"
            v-model="form.firstLevelHitPoints"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('classes.editor.fixedHitPointsPerLevel')"
          name="fixedHitPointsPerLevel"
          :hint="t('classes.editor.fixedHitPointsPerLevelHint')"
          required
          :error="errors.fixedHitPointsPerLevel"
        >
          <TextInput
            :id="f.id"
            v-model="form.fixedHitPointsPerLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
      </div>

      <h3 class="eyebrow mt-2">
        {{ t("classes.editor.levels") }}
      </h3>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('classes.editor.maximumLevel')"
          name="maximumLevel"
          :hint="t('classes.editor.maximumLevelHint')"
          required
          :error="errors.maximumLevel"
        >
          <TextInput
            :id="f.id"
            v-model="form.maximumLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('classes.editor.subclassSelectionLevel')"
          name="subclassSelectionLevel"
          :hint="t('classes.editor.subclassSelectionLevelHint')"
          required
          :error="errors.subclassSelectionLevel"
        >
          <TextInput
            :id="f.id"
            v-model="form.subclassSelectionLevel"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
      </div>

      <FormField
        :label="t('classes.dialog.primary')"
        name="primaryAbilities"
        :hint="t('classes.editor.primaryHint')"
        required
        :error="errors.primaryAbilities"
      >
        <div class="flex flex-col gap-3">
          <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-x-4">
            <CheckBox
              v-for="ability in ABILITIES"
              :key="ability"
              :model-value="form.primaryAbilities.includes(ability)"
              :label="rules.ability(ability)"
              @update:model-value="toggleAbility(ability, $event as boolean)"
            />
          </div>
          <SegmentedControl
            v-if="form.primaryAbilities.length > 1"
            v-model="form.primaryMode"
            :options="modeOptions"
            :label="t('classes.editor.primaryMode')"
          />
        </div>
      </FormField>
    </template>

    <FormField
      v-else
      v-slot="f"
      :label="t('classes.editor.description')"
      name="description"
      :hint="t('classes.editor.descriptionHint')"
      :error="errors.description"
    >
      <RichTextEditor
        :id="f.id"
        v-model="form.description"
        :invalid="f.invalid"
      />
    </FormField>
  </div>
</template>

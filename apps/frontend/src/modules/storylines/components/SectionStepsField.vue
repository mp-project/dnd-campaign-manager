<script setup lang="ts">
/**
 * How a scene unfolds: steps with a kind, how long they take, a text, and the place, person and
 * encounter they are about (active content of the campaign). Moved up and down; their order is the
 * order they happen. Serves the scene (`at` "steps") and its variants' own steps (`at`
 * "variants.<key>.steps", `bare` without legend and hint).
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { StorylineStepType } from "../api";
import { moved } from "../editorShared";
import { blankStep, type StepRow } from "../sectionEditing";

const steps = defineModel<StepRow[]>("steps", { required: true });
const props = withDefaults(defineProps<{ campaignId: string; errors: Record<string, string>; at?: string; name?: string; bare?: boolean }>(), {
  at: "steps",
  name: "steps",
  bare: false,
});

const { t } = useAppI18n();
/** Errors by the form's paths: `steps` stands for `at`. */
const error = (path: string) => props.errors[path.replace(/^steps/, props.at)] ?? "";

const STEP_TYPES: readonly StorylineStepType[] = ["EXPLORATION", "CONVERSATION", "COMBAT", "PUZZLE", "CUTSCENE"];
// i18n-dynamic: storylines.stepTypes.*
const typeOptions = computed(() => STEP_TYPES.map((value) => ({ value, label: t(`storylines.stepTypes.${value}`) })));
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend
      class="text-sm font-semibold text-ink"
      :class="bare && 'sr-only'"
    >
      {{ t("storylines.editor.steps") }}
    </legend>
    <p
      v-if="!bare"
      class="meta"
    >
      {{ t("storylines.editor.stepsHint") }}
    </p>
    <p
      v-if="error('steps')"
      class="text-danger"
      role="alert"
    >
      {{ error("steps") }}
    </p>
    <p
      v-if="!steps.length"
      class="text-ink-2"
    >
      {{ t("storylines.editor.noSteps") }}
    </p>
    <div
      v-for="(step, index) in steps"
      :key="step.key"
      class="card-sunk flex flex-col gap-3 p-3"
    >
      <div class="flex items-start gap-2">
        <FormField
          v-slot="f"
          :label="t('storylines.editor.step', { n: index + 1 })"
          :name="name"
          required
          :error="error(`steps.${step.key}.title`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="step.title"
            :placeholder="t('storylines.editor.stepPlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <div class="mt-7 flex shrink-0">
          <IconButton
            icon="ui-chevron-up"
            size="sm"
            :label="t('storylines.editor.moveUp', { n: index + 1 })"
            :disabled="index === 0"
            @click="steps = moved(steps, index, -1)"
          />
          <IconButton
            icon="ui-chevron-down"
            size="sm"
            :label="t('storylines.editor.moveDown', { n: index + 1 })"
            :disabled="index === steps.length - 1"
            @click="steps = moved(steps, index, 1)"
          />
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            :label="t('storylines.editor.removeStep', { n: index + 1 })"
            @click="steps = steps.filter((entry) => entry.key !== step.key)"
          />
        </div>
      </div>
      <div class="grid gap-4 md:grid-cols-[1fr_9rem]">
        <FormField
          v-slot="f"
          :label="t('storylines.editor.stepType')"
          :name="name"
        >
          <SelectInput
            :id="f.id"
            v-model="step.type"
            :options="typeOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('storylines.editor.stepDuration')"
          :name="name"
          :error="error(`steps.${step.key}.duration`)"
        >
          <TextInput
            :id="f.id"
            v-model="step.duration"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.stepDescription')"
        :name="name"
        :error="error(`steps.${step.key}.description`)"
      >
        <TextArea
          :id="f.id"
          v-model="step.description"
          :rows="2"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-3">
        <FormField
          :label="t('storylines.editor.stepLocation')"
          :name="name"
          :error="error(`steps.${step.key}.location`)"
        >
          <ContentReferenceInput
            :id="`${at}-${step.key}-location`"
            v-model="step.locationAssetId"
            :campaign-id="campaignId"
            :types="['LOCATION']"
            icon="nav-orte"
            :invalid="!!error(`steps.${step.key}.location`)"
          />
        </FormField>
        <FormField
          :label="t('storylines.editor.stepNpc')"
          :name="name"
          :error="error(`steps.${step.key}.npc`)"
        >
          <ContentReferenceInput
            :id="`${at}-${step.key}-npc`"
            v-model="step.npcAssetId"
            :campaign-id="campaignId"
            :types="['NPC']"
            icon="ui-user"
            :invalid="!!error(`steps.${step.key}.npc`)"
          />
        </FormField>
        <FormField
          :label="t('storylines.editor.stepEncounter')"
          :name="name"
          :error="error(`steps.${step.key}.encounter`)"
        >
          <ContentReferenceInput
            :id="`${at}-${step.key}-encounter`"
            v-model="step.encounterAssetId"
            :campaign-id="campaignId"
            :types="['ENCOUNTER']"
            icon="nav-encounter"
            :invalid="!!error(`steps.${step.key}.encounter`)"
          />
        </FormField>
      </div>
    </div>
    <BaseButton
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="steps = [...steps, blankStep(steps)]"
    >
      {{ t("storylines.editor.addStep") }}
    </BaseButton>
  </fieldset>
</template>
